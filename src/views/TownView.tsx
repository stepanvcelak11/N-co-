// Město: everything that earns money without moving the war, in one place.
// Left: the town market (sell everyday goods to townsfolk, optionally cheat).
// Right: own material sites (passive production every morning).
import { CATALOG, RESOURCE_INFO, WORKSHOP_INFO, lotName } from '../engine/catalog';
import { buildSite } from '../engine/simulation';
import { SITES, SITE_MAX, siteHalted, siteLevel, sitesUpkeep } from '../engine/sites';
import { TOWN, repMult, townBuys, townOpen, townState } from '../engine/town';
import { isKnown } from '../engine/tech';
import type { GameState, Resource } from '../engine/types';
import { RESOURCES } from '../engine/types';
import { useGame } from '../store/gameStore';
import { ItemIcon, ResourceIcon } from '../art/icons';
import { Btn, Empty, InfoTip, Panel, Pill, cx, fmt } from '../components/ui';
import { TownCard, TownSellButtons } from '../components/TownMarket';
import { RESOURCE_COLOR, STATUS, WORKSHOP_COLOR } from '../theme';
import { L, GOLD, days } from '../i18n';

function TownMarketPanel({ game }: { game: GameState }) {
  const open = townOpen(game);
  const lots = game.stock.filter((l) => townBuys(l.itemId));
  const t = townState(game);
  return (
    <Panel icon="🏘" title={L('Městský trh', 'Town market')} className="min-h-0" bodyClass="min-h-0 space-y-1.5 overflow-y-auto p-1.5 tab:p-2">
      <TownCard game={game} />
      {open && (
        <>
          <h3 className="pt-0.5 text-[10px] font-semibold uppercase tracking-wide text-ash">{L('Ve skladu pro město', 'In stock for the town')}</h3>
          {lots.length ? (
            <ul className="space-y-1">
              {lots.map((l) => (
                <li key={l.id} className="rounded border border-slate-edge bg-slate-raised/40 p-1.5">
                  <div className="flex items-center gap-1.5">
                    <ItemIcon id={l.itemId} size={26} broken={l.sabotage !== 'NONE'} />
                    <span className="min-w-0 flex-1 truncate text-[11px] font-semibold text-parchment">{lotName(l.itemId, l.quality)}</span>
                    {l.sabotage !== 'NONE' && <Pill kind="warn">{L('sabotáž', 'sabotaged')}</Pill>}
                    <span className="font-mono text-[11px] text-parchment">×{l.qty}</span>
                  </div>
                  <TownSellButtons game={game} lot={l} />
                </li>
              ))}
            </ul>
          ) : (
            <Empty>{L('Ve skladu teď nemáte nic, co měšťané kupují. Vyrobte něco z nabídky níže v Manufaktuře; hotové šarže se tu objeví ráno.', 'Nothing in stock the townsfolk buy right now. Make something from the list below in the Manufactory; finished batches appear here in the morning.')}</Empty>
          )}
        </>
      )}
      <h3 className="pt-0.5 text-[10px] font-semibold uppercase tracking-wide text-ash">
        {L('Co město kupuje (cena za kus dnes)', 'What the town buys (price per piece today)')}
        <InfoTip className="normal-case tracking-normal font-normal">
          {L(
          `Město koupí nejvýš ${TOWN.maxDemand} kusů denně, přes noc se poptávka doplní o ${TOWN.refill}. Mistrovská kvalita platí ×${TOWN.quality.MASTERWORK}, náhražka ×${TOWN.quality.SUBSTITUTE}. Šizení vynese ×${TOWN.cheat.priceMult}, ale když vás chytí, cech vybere pokutu ${Math.round(TOWN.cheat.fine * 100)} % tržby a pověst spadne. Pod ${TOWN.closedBelow} vás na trh nepustí.`,
          `The town buys at most ${TOWN.maxDemand} pieces a day; overnight demand refills by ${TOWN.refill}. Masterwork pays ×${TOWN.quality.MASTERWORK}, substitute ×${TOWN.quality.SUBSTITUTE}. Cheating pays ×${TOWN.cheat.priceMult}, but if you are caught the guild fines you ${Math.round(TOWN.cheat.fine * 100)} % of the takings and your name drops. Below ${TOWN.closedBelow} you are barred from the market.`,
        )}
        </InfoTip>
      </h3>
      <ul className="grid grid-cols-1 gap-1 desk:grid-cols-2">
        {TOWN.items.map((id) => {
          const it = CATALOG[id];
          const known = isKnown(game, id);
          const per = Math.round(it.baseSellPrice * TOWN.ratio * repMult(t.rep));
          return (
            <li key={id} className={cx('flex items-center gap-1.5 rounded border border-slate-edge px-1.5 py-1 text-[10px]', !known && 'opacity-60')}>
              <ItemIcon id={id} size={22} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-parchment">{it.short}</span>
                <span className="block truncate" style={{ color: WORKSHOP_COLOR[it.workshop] }}>
                  {WORKSHOP_INFO[it.workshop].name} · {days(it.productionDays)}
                  {!known && <span className="text-ash"> · {L('recept z Rýsovny', 'recipe from the drafting room')}</span>}
                </span>
              </span>
              <span className="font-mono font-semibold text-brass">
                ~{fmt(per)} {GOLD}
              </span>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

function SiteCard({ game, r }: { game: GameState; r: Resource }) {
  const run = useGame((s) => s.run);
  const def = SITES[r];
  const lvl = siteLevel(game, r);
  const halted = lvl > 0 && siteHalted(game, r);
  const next = lvl < SITE_MAX ? def.cost[lvl] : 0;
  const c = RESOURCE_COLOR[r];
  // Daily gain of one more level at today's price, and how long it takes to pay off.
  const gain = def.out * game.prices[r] - def.upkeep;
  const payback = gain > 0 ? Math.ceil(next / gain) : null;
  return (
    <li className="rounded border p-1.5 text-[10px] tab:text-[11px]" style={{ borderColor: lvl ? `${c}77` : '#6b4e2c', background: lvl ? `${c}12` : undefined, boxShadow: lvl ? `inset 3px 0 0 ${c}` : undefined }}>
      <div className="flex items-center gap-1.5">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded" style={{ background: `${c}22` }}>
          <ResourceIcon id={r} size={28} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold text-parchment">
            {def.icon} {def.name}
          </span>
          <span className="flex items-center gap-1" style={{ color: c }}>
            {RESOURCE_INFO[r].name}
            <span className="ml-1 inline-flex gap-0.5">
              {[1, 2, 3].map((l) => (
                <span key={l} className="inline-block h-2 w-2 rotate-45" style={{ background: l <= lvl ? c : '#6b4e2c' }} />
              ))}
            </span>
          </span>
        </span>
        {lvl > 0 && (halted ? <Pill kind="warn">{L('⛔ dnes stojí', '⛔ idle today')}</Pill> : <Pill color={c}>+{lvl * def.out} {L('/den', '/day')}</Pill>)}
      </div>
      <p className="mt-0.5 text-ash">{def.flavor}</p>
      <div className="mt-1 flex flex-wrap items-center gap-1.5">
        <span className="text-ash">
          {L('úroveň', 'level')} {lvl}/{SITE_MAX}
          {lvl > 0 && ` · ${L('údržba', 'upkeep')} ${lvl * def.upkeep} ${GOLD}${L('/den', '/day')}`}
        </span>
        {lvl < SITE_MAX ? (
          <>
            <span className="ml-auto text-right text-ash">
              +{def.out} {L('/den', '/day')} · {L('údržba', 'upkeep')} +{def.upkeep} {GOLD}
              {payback !== null && <span className="block">{L(`vrátí se za ~${payback} dní (dnešní ceny)`, `pays off in ~${payback} days (today's prices)`)}</span>}
            </span>
            <Btn small variant={lvl ? 'ghost' : 'alliance'} onClick={() => run((s) => buildSite(s, r), 'hammer')} disabled={game.gold < next}>
              {lvl ? L('⇧ Rozšířit', '⇧ Expand') : L('🏭 Postavit', '🏭 Build')} · {fmt(next)} {GOLD}
            </Btn>
          </>
        ) : (
          <span className="ml-auto" style={{ color: STATUS.good }}>
            {L('✓ plně rozšířeno', '✓ fully expanded')}
          </span>
        )}
      </div>
    </li>
  );
}

function SitesPanel({ game }: { game: GameState }) {
  const owned = RESOURCES.filter((r) => siteLevel(game, r) > 0);
  const upkeep = sitesUpkeep(game);
  return (
    <Panel
      icon="🏭"
      title={L('Vlastní zdroje surovin', 'Own material sites')}
      className="min-h-0"
      bodyClass="min-h-0 space-y-1.5 overflow-y-auto p-1.5 tab:p-2"
      right={owned.length ? <span className="font-mono text-[10px] text-ash">−{upkeep} {GOLD}{L('/den', '/day')}</span> : undefined}
    >
      <div className="text-[10px] text-ash tab:text-[11px]">
        {L('Doly, milíře a pily: každé ráno suroviny zdarma, za denní údržbu.', 'Mines, kilns and sawmills: free materials every morning, for daily upkeep.')}
        <InfoTip>
          {L(
          'Pasivní výroba: postavte si důl, milíř nebo pilu a každé ráno vám sám přidá suroviny do skladu, za malou denní údržbu (platí se s mzdami). Když se poblíž bojuje, ten den stojí. Každý zdroj jde rozšířit až na 3. úroveň.',
          'Passive production: build a mine, kiln or sawmill and every morning it adds materials to your store by itself, for a small daily upkeep (paid with wages). When there is fighting nearby, it stops for that day. Each site can be expanded up to level 3.',
        )}
        </InfoTip>
      </div>
      {owned.length > 0 && (
        <p className="rounded bg-[#1a1009] px-1.5 py-1 text-[10px] text-parchment">
          {L('Každé ráno', 'Every morning')}:{' '}
          {owned.map((r) => `${RESOURCE_INFO[r].name} +${siteLevel(game, r) * SITES[r].out}`).join(', ')}
        </p>
      )}
      <ul className="space-y-1.5">
        {RESOURCES.map((r) => (
          <SiteCard key={r} game={game} r={r} />
        ))}
      </ul>
    </Panel>
  );
}

export function TownView() {
  const game = useGame((s) => s.game);
  return (
    <div className="grid h-full min-h-0 grid-cols-2 gap-1.5 p-1.5 tab:gap-2 tab:p-2">
      <TownMarketPanel game={game} />
      <SitesPanel game={game} />
    </div>
  );
}
