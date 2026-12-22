// Město: everything that earns money without moving the war, in one place.
// Left: the town market (sell everyday goods to townsfolk, optionally cheat).
// Right: own material sites (passive production every morning).
import { CATALOG, RESOURCE_INFO, WORKSHOP_INFO, lotName } from '../engine/catalog';
import { SkillPerks } from '../components/SkillPerks';
import { buildSite } from '../engine/simulation';
import { SITES, SITE_MAX, siteCost, siteHalted, siteHaltProvinces, siteLevel, siteOutput, siteStoreCap, sitesUpkeep } from '../engine/sites';
import { nodes } from '../engine/campaign';
import { mod } from '../engine/skills';
import { TOWN, repMult, townBuys, townOpen, townState } from '../engine/town';
import { isKnown } from '../engine/tech';
import type { GameState, Resource } from '../engine/types';
import { RESOURCES } from '../engine/types';
import { useGame } from '../store/gameStore';
import { ItemIcon, ResourceIcon } from '../art/icons';
import { Btn, Empty, InfoTip, Panel, Pill, cx, fmt } from '../components/ui';
import { TownCard, TownSellButtons } from '../components/TownMarket';
import { Boarded, isLocked, WoodCover } from '../components/PathLock';
import { BetCard } from '../components/BetCard';
import { RESOURCE_COLOR, STATUS, WORKSHOP_COLOR } from '../theme';
import { L, GOLD, days } from '../i18n';

function TownMarketPanel({ game }: { game: GameState }) {
  const open = townOpen(game) && !isLocked(game, 'MERCHANT');
  const lots = game.stock.filter((l) => townBuys(l.itemId, game));
  const t = townState(game);
  return (
    <Panel icon="🏘" title={L('Městský trh', 'Town market')} className="min-h-0 flex-1" bodyClass="min-h-0 space-y-1.5 overflow-y-auto p-1.5 tab:p-2">
      <TownCard game={game} />
      <SkillPerks game={game} area="town" />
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
            <li key={id} className={cx('flex items-center gap-2 rounded border border-slate-edge bg-[#1a1009] px-2 py-1.5 text-[11px] tab:text-xs', !known && 'opacity-60')}>
              <ItemIcon id={id} size={30} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-parchment">{it.short}</span>
                <span className="block truncate" style={{ color: WORKSHOP_COLOR[it.workshop] }}>
                  {WORKSHOP_INFO[it.workshop].name} · {days(it.productionDays)}
                  {!known && <span className="text-ash"> · {L('recept z Rýsovny', 'recipe from the drafting room')}</span>}
                </span>
              </span>
              <span className="font-mono text-[13px] font-semibold text-brass">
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
  const haltAt = siteHaltProvinces(game, r);
  const cap = siteStoreCap(game, r);
  const full = lvl > 0 && game.materials[r] >= cap;
  const battle = nodes(game)[game.operation.nodeId]?.name;
  const next = lvl < SITE_MAX ? siteCost(game, r) : 0;
  const c = RESOURCE_COLOR[r];
  return (
    <li
      className="relative flex max-h-[120px] min-h-[64px] flex-1 items-center gap-2 overflow-hidden rounded-md border px-2 py-1.5 text-[11px] tab:text-xs"
      title={def.flavor}
      style={{
        borderColor: lvl ? `${c}aa` : '#6b4e2c',
        background: `radial-gradient(ellipse at 15% 50%, ${c}${lvl ? '38' : '14'}, transparent 60%), linear-gradient(180deg, #2a1c10, #1a1009)`,
        boxShadow: `inset 4px 0 0 ${lvl ? c : '#6b4e2c'}, ${lvl && !halted ? `0 0 14px -6px ${c}` : '0 3px 8px -6px #000'}`,
      }}
    >
      <span className="pointer-events-none absolute -right-3 top-1/2 -translate-y-1/2 opacity-[0.09]" aria-hidden>
        <ResourceIcon id={r} size={110} />
      </span>
      <span
        className="relative grid h-12 w-12 shrink-0 place-items-center rounded-full tab:h-14 tab:w-14"
        style={{ background: `radial-gradient(circle at 35% 30%, ${c}66, #1a1009 75%)`, boxShadow: `0 0 0 2px #0d0804, 0 0 0 3px ${lvl ? c : '#6b4e2c'}, inset 0 2px 3px #fff3`, filter: lvl ? undefined : 'saturate(.5)' }}
      >
        <ResourceIcon id={r} size={34} />
        {lvl > 0 && !halted && <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 animate-pulse rounded-full border border-[#0d0804]" style={{ background: c }} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-display text-[13px] text-parchment tab:text-sm">{def.name}</span>
        <span className="mt-0.5 flex items-center gap-1.5">
          <span className="inline-flex gap-1" title={L(`Úroveň ${lvl} ze ${SITE_MAX}`, `Level ${lvl} of ${SITE_MAX}`)}>
            {Array.from({ length: SITE_MAX }, (_, i) => (
              <span key={i} className="inline-block h-2.5 w-2.5 rotate-45" style={{ background: i < lvl ? c : '#3a2817', boxShadow: `0 0 0 1px ${c}88` }} />
            ))}
          </span>
          {lvl > 0 &&
            (halted ? (
              <Pill kind="warn">{L(`⛔ stojí — boj o ${battle}`, `⛔ idle — fighting at ${battle}`)}</Pill>
            ) : full ? (
              <Pill kind="warn">{L('📦 plný sklad', '📦 storage full')}</Pill>
            ) : (
              <Pill color={c}>
                +{siteOutput(game, r)} {RESOURCE_INFO[r].name.toLowerCase()} {L('/den', '/day')}
              </Pill>
            ))}
        </span>
        <span className="mt-0.5 block truncate text-[10px] text-ash" data-site-halt={r}>
          {lvl > 0 && (
            <>
              {L('údržba', 'upkeep')} {lvl * def.upkeep} {GOLD}
              {L('/den', '/day')} · {L('sklad', 'store')} {Math.floor(game.materials[r])}/{cap} ·{' '}
            </>
          )}
          {mod(game, 'siteNoHalt') ? (
            <span style={{ color: STATUS.good }}>{L('nezastaví ho žádný boj', 'no battle stops it')}</span>
          ) : haltAt.length ? (
            <span style={{ color: halted ? STATUS.bad : undefined }}>{L(`stojí při boji o: ${haltAt.join(', ')}`, `stops when ${haltAt.join(' or ')} is fought over`)}</span>
          ) : (
            <span style={{ color: STATUS.good }}>{L('mimo frontu, nestojí nikdy', 'off the front, never stops')}</span>
          )}
        </span>
      </span>
      {isLocked(game, 'INDUSTRY') ? (
        <span className="text-[11px] text-ash">🔒</span>
      ) : lvl < SITE_MAX ? (
        <Btn variant={lvl ? 'ghost' : 'alliance'} onClick={() => run((s) => buildSite(s, r), 'hammer')} disabled={game.gold < next} title={L(`+${def.out} ${RESOURCE_INFO[r].name.toLowerCase()} denně, údržba +${def.upkeep} ${GOLD}/den`, `+${def.out} ${RESOURCE_INFO[r].name.toLowerCase()} a day, upkeep +${def.upkeep} ${GOLD}/day`)}>
          <span className="flex flex-col items-center leading-tight">
            <span>{lvl ? L('⇧ Rozšířit', '⇧ Expand') : L('🏭 Postavit', '🏭 Build')}</span>
            <span className="font-mono text-[10px] opacity-90">
              {fmt(next)} {GOLD} · +{siteOutput(game, r, lvl + 1) - siteOutput(game, r)}/{L('den', 'day')}
            </span>
          </span>
        </Btn>
      ) : (
        <span style={{ color: STATUS.good }}>✓ max</span>
      )}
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
      bodyClass="flex min-h-0 flex-col gap-1.5 overflow-y-auto p-1.5 tab:p-2"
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
          {owned.map((r) => `${RESOURCE_INFO[r].name} +${siteOutput(game, r)}`).join(', ')}
        </p>
      )}
      <ul className="flex flex-1 flex-col gap-1.5">
        {RESOURCES.map((r) => (
          <SiteCard key={r} game={game} r={r} />
        ))}
      </ul>
    </Panel>
  );
}

/** Neither town path is open: a quiet street of shuttered stalls instead of two walls of planks. */
function ClosedTown({ game }: { game: GameState }) {
  const setView = useGame((s) => s.setView);
  return (
    <div className="flex h-full min-h-0 items-center justify-center overflow-y-auto p-2 tab:p-4">
      <div className="w-full max-w-[720px] space-y-2.5 tab:space-y-4">
        <div className="text-center">
          <h2 className="font-display text-lg text-brass tab:text-2xl">{L('Město má zatím zavřeno', 'The town is still shuttered')}</h2>
          <p className="mx-auto mt-1 max-w-[520px] text-[12px] leading-snug text-parchment/75 tab:text-sm">
            {L('Prodej měšťanům a vlastní zdroje surovin otevřou cesty ve stromu dovedností.', 'Selling to townsfolk and your own material sites open with paths in the skill tree.')}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2 tab:gap-3">
          <WoodCover path="MERCHANT" title={L('Městský trh', 'Town market')} minH={130} />
          <WoodCover path="INDUSTRY" title={L('Vlastní zdroje', 'Own sites')} minH={130} />
        </div>
        {!isLocked(game, 'BANKER') && (
          <div className="wood rounded border border-[#8a6a3a] p-1.5">
            <BetCard game={game} />
          </div>
        )}
        <div className="text-center">
          <button type="button" className="btn-ghost min-h-[40px] rounded-md px-3 text-[12px] tab:text-sm" onClick={() => setView('skills')}>
            {L('Otevřít strom dovedností ›', 'Open the skill tree ›')}
          </button>
        </div>
      </div>
    </div>
  );
}

export function TownView() {
  const game = useGame((s) => s.game);
  const noMarket = isLocked(game, 'MERCHANT');
  const noSites = isLocked(game, 'INDUSTRY');
  if (noMarket && noSites) return <ClosedTown game={game} />;
  return (
    <div className="grid h-full min-h-0 grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-1.5 p-1.5 tab:gap-2 tab:p-2">
      <div className="flex min-h-0 flex-col gap-1.5 tab:gap-2">
        <Boarded path="MERCHANT" game={game} title={L('Městský trh', 'Town market')} className={noMarket ? 'shrink-0' : 'min-h-0 flex-1'} minH={140}>
          <TownMarketPanel game={game} />
        </Boarded>
        {!isLocked(game, 'BANKER') && (
          <div className="wood shrink-0 rounded border border-[#8a6a3a] p-1.5">
            <BetCard game={game} />
          </div>
        )}
      </div>
      <div className="flex min-h-0 flex-col">
        <Boarded path="INDUSTRY" game={game} title={L('Vlastní doly, milíře a pily', 'Own mines, kilns and sawmills')} className={noSites ? 'shrink-0' : 'min-h-0 flex-1'} minH={140}>
          <SitesPanel game={game} />
        </Boarded>
      </div>
    </div>
  );
}
