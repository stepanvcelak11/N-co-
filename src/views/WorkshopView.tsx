import { useEffect, useMemo, useState } from 'react';
import {
  CATALOG,
  QUALITY_INFO,
  RESOURCE_INFO,
  SABOTAGE_INFO,
  STAGE_INFO,
  WEATHER_INFO,
  WORKSHOP_CAPACITY,
  WORKSHOP_INFO,
  contextMultiplier,
  lotName,
  materialCostAtPrices,
  scaledMaterials,
} from '../engine/catalog';
import { FACTION_INFO, NODES, enemyOf } from '../engine/campaign';
import { TRAIT_INFO, todaysStage } from '../engine/economy';
import { buyMaterial, cancelOrder, capacityOf, enqueueBatches, masterOf, productionPlan, sellToBlackMarket, sellToTown, upgradeWorkshop } from '../engine/simulation';
import { TOWN, cheatRisk, townBuys, townOpen, townQty, townQuote, townState } from '../engine/town';
import { blackMarketQuote } from '../engine/rival';
import type { Faction, GameState, ItemId, Quality, Resource, Sabotage, WorkshopId } from '../engine/types';
import { ITEM_IDS } from '../engine/catalog';
import { WORKSHOPS } from '../engine/types';
import { useGame } from '../store/gameStore';
import { isKnown, techState, workshopOpen } from '../engine/tech';
import { TechTree } from '../components/TechTree';
import { ItemIcon, ResourceIcon, WorkshopIcon, Coin } from '../art/icons';
import { MasterAvatar } from '../art/portraits';
import { Ring } from '../art/charts';
import { Btn, Empty, Panel, Pill, Seg, Tag, cx, fmt } from '../components/ui';
import { RESOURCE_COLOR, ROLE_COLOR, STATUS, WORKSHOP_COLOR } from '../theme';
import { L, GOLD, days } from '../i18n';

/** Glowing hearth behind the workshop icon: hot when working, ash-grey when idle.
 *  Deliberately static: any continuous animation here (CSS or SMIL) made some Android
 *  GPUs show corrupted / stale raster tiles across the whole workshop view. */
function Hearth({ ws, active, blocked }: { ws: WorkshopId; active: boolean; blocked: boolean }) {
  const hot = active && !blocked;
  const gid = `hearth-${ws}`;
  return (
    <div className="relative grid h-12 w-12 shrink-0 place-items-center rounded-md border border-slate-edge bg-[#0f1216] tab:h-14 tab:w-14">
      <svg viewBox="0 0 56 56" className="absolute inset-0 h-full w-full" aria-hidden>
        <defs>
          <radialGradient id={gid} cx="50%" cy="100%" r="70%">
            <stop offset="0" stopColor="#ffb347" />
            <stop offset="0.45" stopColor="#e0782f" stopOpacity="0.8" />
            <stop offset="1" stopColor="#e0782f" stopOpacity="0" />
          </radialGradient>
        </defs>
        {hot ? (
          <g>
            <ellipse cx="28" cy="56" rx="26" ry="24" fill={`url(#${gid})`} opacity="0.85" />
            {[18, 28, 38].map((x, i) => (
              <circle key={x} cx={x} cy={22 + i * 6} r="1.2" fill="#ffd27a" opacity={0.9 - i * 0.2} />
            ))}
          </g>
        ) : (
          <ellipse cx="28" cy="54" rx="18" ry="4" fill="#2a2f3a" />
        )}
      </svg>
      <WorkshopIcon id={ws} size={30} className={cx('relative', !active && 'opacity-50 grayscale')} />
      {blocked && <div className="absolute inset-0 grid place-items-center rounded-md bg-empire/40 text-lg">⛓</div>}
    </div>
  );
}

export const QUALITY_COLOR: Record<Quality, string> = { STANDARD: '#8b909c', MASTERWORK: '#d4a359', SUBSTITUTE: '#9b7b5c' };

export function LotTags({ quality, sabotage }: { quality: Quality; sabotage: Sabotage }) {
  return (
    <span className="inline-flex flex-wrap gap-0.5">
      <Tag color={QUALITY_COLOR[quality]}>{QUALITY_INFO[quality].name}</Tag>
      {sabotage !== 'NONE' && (
        <Tag color="#d97724" title={SABOTAGE_INFO[sabotage].desc}>
          ⚠ {SABOTAGE_INFO[sabotage].name}
        </Tag>
      )}
    </span>
  );
}

function EffBar({ label, m, role }: { label: string; m: number; role: 'ATTACK' | 'DEFENSE' }) {
  const pct = Math.min(100, (m / 2) * 100);
  const rc = ROLE_COLOR[role];
  return (
    <div className="flex items-center gap-1 text-[9px]" style={{ color: rc }} title={L(`${label} ×${m.toFixed(2)} pro dnešní fázi`, `${label} ×${m.toFixed(2)} for today's phase`)}>
      <span className="w-12 shrink-0 whitespace-nowrap font-semibold">{role === 'ATTACK' ? '⚔' : '🛡'} {label}</span>
      <span className="relative h-2 flex-1 overflow-hidden rounded-full" style={{ background: `${rc}22` }}>
        <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${pct}%`, background: rc, opacity: m >= 1.05 ? 1 : m >= 0.8 ? 0.7 : 0.45 }} />
        <span className="absolute inset-y-0 left-1/2 w-px bg-coal" />
      </span>
      <span className="w-7 text-right font-mono" style={{ color: effColor(m) }}>
        ×{m.toFixed(1)}
      </span>
    </div>
  );
}

function effColor(m: number) {
  return m >= 1.35 ? '#7fd1a8' : m >= 1.05 ? '#d4a359' : m >= 0.8 ? '#8b909c' : '#d48a80';
}

function WorkshopCard({ ws, game, selected, onSelect }: { ws: WorkshopId; game: GameState; selected: boolean; onSelect: () => void }) {
  const run = useGame((s) => s.run);
  const w = game.workshops[ws];
  const m = masterOf(game, ws);
  const info = WORKSHOP_INFO[ws];
  const blocked = game.day < w.blockedUntil;
  const wc = WORKSHOP_COLOR[ws];
  const open = workshopOpen(game, ws);
  return (
    <div
      onClick={onSelect}
      className={cx('cursor-pointer rounded border p-1.5 transition-colors tab:p-2', selected ? '' : 'border-slate-edge bg-slate-raised/50 hover:border-ash/50')}
      style={{ boxShadow: `inset 3px 0 0 ${wc}`, ...(selected ? { borderColor: `${wc}b0`, background: `${wc}14` } : {}) }}
    >
      <div className="flex items-center gap-2">
        <div className={cx(!open && 'opacity-60 grayscale')}>
          <Hearth ws={ws} active={w.queue.length > 0} blocked={blocked} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="font-display text-xs font-semibold tab:text-sm" style={{ color: wc }}>{info.name}</span>
            <span className="flex gap-0.5" title={L(`Úroveň ${w.level} · ${WORKSHOP_CAPACITY[w.level]} ks najednou`, `Level ${w.level} · ${WORKSHOP_CAPACITY[w.level]} pcs at once`)}>
              {[1, 2, 3].map((l) => (
                <span key={l} className="h-2 w-2 rotate-45 border" style={l <= w.level ? { borderColor: wc, background: wc } : { borderColor: '#2e3442' }} />
              ))}
            </span>
            {blocked && <Tag color="#b84438">{L('stojí', "idle")}</Tag>}
            {!open && <Tag color="#8b909c">{L('🔒 zavřeno', "🔒 closed")}</Tag>}
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-[10px] text-ash tab:text-[11px]">
            {m ? (
              <>
                <MasterAvatar m={m} size={22} />
                <span className="truncate">
                  <span className="text-parchment">{m.name}</span> · {TRAIT_INFO[m.trait].name}
                </span>
                <span className="ml-auto flex items-center gap-1" title={L("Loajalita", "Loyalty")}>
                  <span className="relative h-1.5 w-10 overflow-hidden rounded-full bg-slate-edge">
                    <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${m.loyalty}%`, background: m.loyalty < 35 ? '#cf4f3c' : m.loyalty < 55 ? '#d97724' : '#24a89a' }} />
                  </span>
                </span>
              </>
            ) : (
              <span className="italic">{L('Bez mistra — najměte ve Správě', "No master — hire one in Management")}</span>
            )}
          </div>
        </div>
        {open && w.level < 3 && (
          <Btn
            small
            className="ml-auto"
            onClick={() => run((s) => upgradeWorkshop(s, ws), 'hammer')}
            disabled={game.gold < info.upgradeCost[w.level]}
            title={L(`Rozšířit na úroveň ${w.level + 1}`, `Expand to level ${w.level + 1}`)}
          >
            ⇧ {fmt(info.upgradeCost[w.level])}
          </Btn>
        )}
      </div>
      <ul className="mt-1 space-y-1">
        {w.queue.length === 0 && open && (
          <li>
            <Pill kind="warn">{L('💤 Nečinná · zadejte výrobu', "💤 Idle · start production")}</Pill>
          </li>
        )}
        {!open && (
          <li>
            <Pill kind="muted">{L('🔬 Otevře se prvním receptem z Rýsovny', "🔬 Opens with its first recipe from the drafting room")}</Pill>
          </li>
        )}
        {w.queue.map((o, i) => (
          <li key={o.id} className={cx('flex items-center gap-1.5 text-[10px] tab:text-[11px]', i > 0 && 'opacity-70')}>
            {i === 0 ? (
              <Ring value={o.daysTotal - o.daysRemaining} max={o.daysTotal} size={30} color={o.sabotage !== 'NONE' ? '#d97724' : wc}>
                <ItemIcon id={o.itemId} size={16} />
              </Ring>
            ) : (
              <span className="grid w-[30px] place-items-center">
                <ItemIcon id={o.itemId} size={16} />
              </span>
            )}
            <span className="min-w-0 flex-1 truncate">
              {lotName(o.itemId, o.quality)} <span className="font-mono text-ash">×{o.qty}</span>
            </span>
            {o.sabotage !== 'NONE' && <span className="text-warn" title={SABOTAGE_INFO[o.sabotage].name}>⚠</span>}
            <Pill kind={o.daysRemaining <= 1 ? 'good' : 'info'} title={L("Zbývá dní", "Days left")}>⧗ {o.daysRemaining} d</Pill>
            <button
              type="button"
              className="px-1 text-ash hover:text-empire"
              title={L("Zrušit zakázku", "Cancel order")}
              onClick={(e) => {
                e.stopPropagation();
                run((s) => cancelOrder(s, ws, o.id));
              }}
            >
              ✕
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function WorkshopView() {
  const game = useGame((s) => s.game);
  const run = useGame((s) => s.run);
  const [ws, setWs] = useState<WorkshopId>('FORGE');
  const items = ITEM_IDS.filter((id) => CATALOG[id].workshop === ws);
  const knownHere = items.filter((id) => isKnown(game, id));
  const [itemId, setItemId] = useState<ItemId>(knownHere[0] ?? items[0]);
  const [quality, setQuality] = useState<Quality>('STANDARD');
  const [sabotage, setSabotage] = useState<Sabotage>('NONE');
  const [target, setTarget] = useState<Faction>('EMPIRE');
  const [qty, setQty] = useState(1);
  const [tab, setTab] = useState<'recipe' | 'stock' | 'tech'>('recipe');
  const draft = useGame((s) => s.draft);
  const setDraft = useGame((s) => s.setDraft);
  useEffect(() => {
    // A contract card asked to "produce this": preselect workshop, recipe and batch size.
    if (!draft) return;
    setWs(draft.workshop);
    setItemId(draft.item);
    setQty(draft.qty);
    setSabotage('NONE');
    setTab('recipe');
    setDraft(null);
  }, [draft, setDraft]);
  const cap = capacityOf(game, ws);
  const current = CATALOG[itemId].workshop === ws && isKnown(game, itemId) ? itemId : (knownHere[0] ?? items[0]);
  const wsOpen = knownHere.length > 0;
  const research = game.tech?.researching;
  const maxQty = Math.max(cap, productionPlan(game, ws, current, 1).maxQty);
  const q = Math.min(qty, maxQty);
  const plan = productionPlan(game, ws, current, q);
  const doneIn = plan.busy + plan.batches * CATALOG[current].productionDays;
  const mats = scaledMaterials(current, quality, sabotage, q);
  const missing = (Object.entries(mats) as [Resource, number][]).filter(([r, n]) => game.materials[r] < n);
  const missingCost = missing.reduce((s, [r, n]) => s + (n - game.materials[r]) * game.prices[r], 0);
  const op = game.operation;
  const stage = todaysStage(game);
  const node = NODES[op.nodeId];
  const def = CATALOG[current];
  const master = masterOf(game, ws);
  const unitCost = materialCostAtPrices(scaledMaterials(current, quality, 'NONE', 1), game.prices);
  const unitPrice = def.baseSellPrice * QUALITY_INFO[quality].priceMult;
  const demand = useMemo(() => {
    const m: Partial<Record<ItemId, number>> = {};
    for (const c of game.contracts) m[c.itemId] = (m[c.itemId] ?? 0) + c.qty - c.delivered;
    return m;
  }, [game.contracts]);
  const stockCount = (id: ItemId) => game.stock.filter((l) => l.itemId === id).reduce((a, l) => a + l.qty, 0);

  const buyMissing = () => {
    let ok = true;
    for (const [r, n] of missing) {
      ok = run((s) => buyMaterial(s, r, n - s.materials[r]), 'coins') && ok;
    }
    return ok;
  };
  const submit = () =>
    run((s) => enqueueBatches(s, { workshop: ws, itemId: current, quality, sabotage, qty: q, intendedFor: sabotage === 'NONE' ? null : target }), 'hammer');

  return (
    <div className="grid h-full min-h-0 grid-cols-2 gap-1.5 p-1.5 tab:grid-cols-[45fr_55fr] tab:gap-2 tab:p-2">
      <Panel icon="⚒️" title={L("Dílny", "Workshops")} className="min-h-0" bodyClass="min-h-0 space-y-1.5 overflow-y-auto p-1.5 tab:p-2">
        {WORKSHOPS.map((w) => (
          <WorkshopCard
            key={w}
            ws={w}
            game={game}
            selected={w === ws}
            onSelect={() => {
              setWs(w);
              setItemId(ITEM_IDS.find((id) => CATALOG[id].workshop === w && isKnown(game, id)) ?? ITEM_IDS.find((id) => CATALOG[id].workshop === w)!);
              setTab(workshopOpen(game, w) ? 'recipe' : 'tech');
            }}
          />
        ))}
      </Panel>
      <Panel
        title={tab === 'recipe' ? L(`Konfigurátor · ${WORKSHOP_INFO[ws].name}`, `Configurator · ${WORKSHOP_INFO[ws].name}`) : tab === 'tech' ? L('Rýsovna · vývoj receptů', "Drafting room · recipe research") : L(`Sklad šarží (${game.stock.length})`, `Batch stock (${game.stock.length})`)}
        right={
          <Seg
            className="!w-auto"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'recipe', label: <span className="px-1">{L('Výroba', "Production")}</span> },
              { value: 'stock', label: <span className="px-1">{L('Sklad ', "Stock ")} {game.stock.length ? `(${game.stock.reduce((a, l) => a + l.qty, 0)})` : ''}</span> },
              ...(game.tech
                ? [
                    {
                      value: 'tech' as const,
                      label: (
                        <span className="px-1" data-tut="tech-tab">
                          {L('🔬 Vývoj', "🔬 Research")}{research ? ` ${research.daysLeft}d` : ''}
                          {!research && <span className="ml-0.5 inline-block h-1.5 w-1.5 rounded-full align-middle" style={{ background: '#f2c14e' }} />}
                        </span>
                      ),
                    },
                  ]
                : []),
            ]}
          />
        }
        className="min-h-0"
        bodyClass="min-h-0 overflow-y-auto p-1.5 tab:p-2"
      >
        {tab === 'tech' ? (
          <TechTree
            game={game}
            onOpen={(w) => {
              setWs(w);
              setItemId(ITEM_IDS.find((id) => CATALOG[id].workshop === w && isKnown(game, id))!);
              setTab('recipe');
            }}
          />
        ) : tab === 'recipe' && !wsOpen ? (
          <div className="space-y-2 py-4 text-center">
            <WorkshopIcon id={ws} size={48} className="mx-auto opacity-50 grayscale" />
            <p className="text-xs text-parchment">{L(`${WORKSHOP_INFO[ws].name} je zatím zavřená.`, `The ${WORKSHOP_INFO[ws].name} is closed for now.`)}</p>
            <p className="text-[11px] text-ash">{L('Otevře se, jakmile v Rýsovně vyvinete její první recept.', "It opens as soon as you develop its first recipe in the drafting room.")}</p>
            <Btn variant="brass" onClick={() => setTab('tech')}>
              {L('🔬 Do Rýsovny', "🔬 To the drafting room")}
            </Btn>
          </div>
        ) : tab === 'recipe' ? (
          <div className="space-y-2">
            <div className="rounded border border-slate-edge bg-[#0f1216] px-2 py-1 text-[10px] text-ash tab:text-[11px]">
              {L('Dnes', 'Today')}: <span className="text-brass">{STAGE_INFO[stage].name}</span> {L('u', 'at')} {node.name} · {L('počasí', 'weather')} {WEATHER_INFO[game.weather].name.toLowerCase()} · {L('útočí', 'attacking')}{' '}
              <span style={{ color: FACTION_INFO[op.attacker].color }}>{FACTION_INFO[op.attacker].short}</span>
            </div>
            <div className="space-y-1">
              {items.map((id) => {
                const d = CATALOG[id];
                if (!isKnown(game, id)) {
                  const st = techState(game, id);
                  return (
                    <button
                      type="button"
                      key={id}
                      onClick={() => setTab('tech')}
                      className="flex w-full items-center gap-2 rounded border border-dashed border-slate-edge p-1.5 text-left opacity-60 hover:opacity-90"
                      title={L("Recept zatím neznáte — vyviňte ho v Rýsovně", "You don't know the recipe yet — develop it in the drafting room")}
                    >
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded border border-slate-edge bg-[#0f1216] grayscale">
                        <ItemIcon id={id} size={22} />
                      </span>
                      <span className="flex-1 truncate text-[11px]">{d.name}</span>
                      <Pill kind={st === 'researching' ? 'info' : 'muted'}>{st === 'researching' ? L('🔬 ve vývoji', "🔬 researching") : st === 'available' ? L('🔬 lze vyvinout', '🔬 can be developed') : L('🔒 zamčeno', "🔒 locked")}</Pill>
                    </button>
                  );
                }
                const mAtt = contextMultiplier(id, stage, node.terrain, game.weather, 'ATTACK');
                const mDef = contextMultiplier(id, stage, node.terrain, game.weather, 'DEFENSE');
                const want = demand[id] ?? 0;
                return (
                  <button
                    type="button"
                    key={id}
                    onClick={() => setItemId(id)}
                    className={cx('w-full rounded border p-1.5 text-left transition-colors', current === id ? 'border-brass/70 bg-brass/10' : 'border-slate-edge hover:border-ash/50')}
                  >
                    <div className="flex items-center gap-2">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded border border-slate-edge bg-[#0f1216]">
                        <ItemIcon id={id} size={30} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="flex-1 truncate text-[11px] font-semibold tab:text-xs">{d.name}</span>
                          <span className="flex items-center gap-0.5 font-mono text-[10px] text-brass">
                            <Coin size={10} />
                            {fmt(d.baseSellPrice)}
                          </span>
                        </div>
                        <div className="mt-1 grid grid-cols-2 gap-x-2">
                          <EffBar label={L("útok", "attack")} m={mAtt} role="ATTACK" />
                          <EffBar label={L('obrana', 'defence')} m={mDef} role="DEFENSE" />
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] text-ash">
                          <span title={L("Dny výroby", "Production days")}>⧗ {d.productionDays} d</span>
                          <span title={L("Základní síla", "Base strength")}>⚔ {d.basePower}</span>
                          {want > 0 && <Pill kind="good" solid>{L('★ poptávka ', "★ in demand ")} {want}</Pill>}
                          {stockCount(id) > 0 && <Tag color="#8b909c">{L('sklad ', "stock ")} {stockCount(id)}</Tag>}
                        </div>
                      </div>
                    </div>
                    {current === id && d.special && <div className="mt-0.5 text-[10px] italic text-[#9fd6bf]">{d.special}</div>}
                  </button>
                );
              })}
            </div>
            <div>
              <div className="mb-0.5 text-[10px] uppercase tracking-wide text-ash">{L('Materiálový standard', "Material standard")}</div>
              <Seg
                value={quality}
                onChange={setQuality}
                options={[
                  { value: 'STANDARD', label: '● Standard', color: '#9fb4c8' },
                  { value: 'MASTERWORK', label: L('★ Mistrovská', "★ Masterwork"), color: '#f2c14e' },
                  { value: 'SUBSTITUTE', label: L('▼ Náhražka', "▼ Substitute"), color: '#c79a6b' },
                ]}
              />
              <p className="mt-0.5 text-[10px] text-ash">
                {quality === 'MASTERWORK' && L('150 % surovin · výkon ×1.35 · cena ×1.4 · +4 důvěry při dodání', "150 % materials · power ×1.35 · price ×1.4 · +4 trust on delivery")}
                {quality === 'STANDARD' && L('100 % surovin · poctivá práce', "100 % materials · honest work")}
                {quality === 'SUBSTITUTE' && L('60 % surovin · výkon ×0.8 · plná cena · riziko +5 podezření', "60 % materials · power ×0.8 · full price · risk +5 suspicion")}
              </p>
            </div>
            <div data-tut="sabotage">
              <div className="mb-0.5 text-[10px] uppercase tracking-wide text-ash">{L('Skrytá sabotáž', "Hidden sabotage")}</div>
              <Seg
                value={sabotage}
                onChange={setSabotage}
                options={[
                  { value: 'NONE', label: L('✓ Žádná', "✓ None"), color: STATUS.good },
                  { value: 'BRITTLE_ALLOY', label: L('⚠ Křehká', "⚠ Brittle"), color: STATUS.warn },
                  { value: 'OFF_BALANCE', label: L('⚠ Těžiště', "⚠ Balance"), color: STATUS.warn },
                  { value: 'BACKDOOR_FLAW', label: L('☠ Slabina', '☠ Flaw'), color: STATUS.bad },
                ]}
              />
              {sabotage !== 'NONE' && (
                <div className="mt-1 space-y-1 rounded border border-warn/40 bg-warn/5 p-1.5 text-[10px] tab:text-[11px]">
                  <p className="text-[#f0c393]">{SABOTAGE_INFO[sabotage].desc}</p>
                  <p className="text-ash">
                    {L('Riziko odhalení: ', "Detection risk: ")} <span className="text-warn">{SABOTAGE_INFO[sabotage].risk}</span>
                    {master?.trait === 'SILENT' && L(' · mistr je mlčenlivý', "· the master is discreet")}
                  </p>
                  <div className="flex items-center gap-1">
                    <span className="text-ash">{L('Určeno pro:', "Intended for:")}</span>
                    <Seg
                      className="!w-auto flex-1"
                      value={target}
                      onChange={setTarget}
                      options={[
                        { value: 'EMPIRE', label: L('Impérium', "Empire"), color: '#e07a6e' },
                        { value: 'ALLIANCE', label: L('Aliance', "Alliance"), color: '#5fbf96' },
                      ]}
                    />
                  </div>
                  {master && master.sympathy === target && <p className="text-empire">⚠ {master.name} {L('sympatizuje s touto stranou: −20 loajality.', 'sympathises with this side: −20 loyalty.')}</p>}
                  {master && master.sympathy === enemyOf(target) && <p className="text-alliance">{L(`${master.name} sabotáž proti ${FACTION_INFO[target].short} uvítá.`, `${master.name} will welcome sabotage against ${FACTION_INFO[target].short}.`)}</p>}
                </div>
              )}
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] uppercase tracking-wide text-ash">{L('Kusů', "Pieces")}</span>
              <div className="flex items-center rounded border border-slate-edge">
                <button type="button" className="h-9 w-9 text-lg hover:bg-slate-raised" onClick={() => setQty(Math.max(1, q - 1))}>
                  −
                </button>
                <span className="w-8 text-center font-mono">{q}</span>
                <button type="button" className="h-9 w-9 text-lg hover:bg-slate-raised" onClick={() => setQty(Math.min(maxQty, q + 1))}>
                  +
                </button>
              </div>
              <span className="text-[10px] leading-tight text-ash">
                {L('dávka', 'batch')} {cap} {L('ks', 'pcs')}
                <br />
                {L('max', 'max')} {maxQty}
              </span>
              <span className="ml-auto text-right text-[10px] text-ash">
                {L('cena', 'price')} ~{fmt(unitPrice * q)} {GOLD}
                <br />
                {L('suroviny', 'materials')} ~{fmt(unitCost * q)} {GOLD}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1 rounded border border-slate-edge bg-[#0f1216] px-1.5 py-1 text-[10px] text-ash tab:text-[11px]" data-tut="batches">
              {Array.from({ length: plan.batches }, (_, i) => (
                <span key={i} className="rounded px-1 font-mono" style={{ background: `${WORKSHOP_COLOR[ws]}26`, color: WORKSHOP_COLOR[ws] }} title={L(`Dávka ${i + 1}`, `Batch ${i + 1}`)}>
                  ⚒ {Math.min(cap, q - i * cap)} {L('ks', 'pcs')}
                </span>
              ))}
              <span>
                {plan.batches > 1 ? L(`${plan.batches} dávky za sebou`, `${plan.batches} batches in a row`) : L('1 dávka', '1 batch')}
                {plan.busy > 0 ? L(` (+ ${plan.busy} d fronta)`, ` (+ ${plan.busy} d queue)`) : ''} · {L('hotovo za', 'ready in')}{' '}
                <span className="font-semibold text-parchment">
                  {days(doneIn)}
                </span>{' '}
                {L(`(ráno ${plan.finishDay}. dne)`, `(morning of day ${plan.finishDay})`)}
              </span>
            </div>
            <div className="flex flex-wrap gap-1">
              {(Object.entries(mats) as [Resource, number][]).map(([r, n]) => (
                <span
                  key={r}
                  className="flex items-center gap-1 rounded-full py-0.5 pl-0.5 pr-2 text-[10px] font-semibold"
                  style={game.materials[r] >= n ? { background: `${RESOURCE_COLOR[r]}1f`, color: RESOURCE_COLOR[r], boxShadow: `inset 0 0 0 1px ${RESOURCE_COLOR[r]}55` } : { background: '#e5584a26', color: '#f0a69c', boxShadow: 'inset 0 0 0 1px #e5584a' }}
                  title={L(`${RESOURCE_INFO[r].name}: potřeba ${n}, skladem ${game.materials[r]}`, `${RESOURCE_INFO[r].name}: need ${n}, in stock ${game.materials[r]}`)}
                >
                  <ResourceIcon id={r} size={20} />
                  <span>{RESOURCE_INFO[r].name}</span>
                  <span className="font-mono">
                    {n}
                    <span className="opacity-60">/{game.materials[r]}</span>
                    {game.materials[r] < n && ' ✗'}
                  </span>
                </span>
              ))}
            </div>
            <div data-tut="produce" className="flex gap-1.5">
              {missing.length > 0 && (
                <Btn variant="ghost" onClick={buyMissing} disabled={game.gold < missingCost} className="flex-1">
                  {L('Dokoupit', 'Buy missing')} ({fmt(missingCost)} {GOLD})
                </Btn>
              )}
              <Btn variant={sabotage !== 'NONE' ? 'warn' : 'brass'} className="flex-1" disabled={missing.length > 0 || !plan.fits} onClick={submit}>
                {L('⚒ Zadat výrobu', "⚒ Start production")}{q > cap ? L(` (${plan.batches} dávky)`, ` (${plan.batches} batches)`) : ''}
              </Btn>
            </div>
            {game.workshops[ws].queue.length >= 3 && <p className="text-[10px] text-warn">{L('Fronta dílny je plná (3 zakázky).', 'The workshop queue is full (3 orders).')}</p>}
          </div>
        ) : (
          <StockList game={game} />
        )}
      </Panel>
    </div>
  );
}

function StockList({ game }: { game: GameState }) {
  const run = useGame((s) => s.run);
  const [fence, setFence] = useState<number | null>(null);
  const bmClosed = !!game.flags.smugglerEnemy || !!game.lastStand;
  const open = townOpen(game);
  if (!game.stock.length)
    return (
      <div className="space-y-1.5">
        <TownCard game={game} />
        <Empty>{L('Sklad je prázdný. Hotové šarže se objeví ráno po dokončení výroby.', "The stock is empty. Finished batches appear the morning after production completes.")}</Empty>
      </div>
    );
  return (
    <ul className="space-y-1">
      <li>
        <TownCard game={game} />
      </li>
      {[...game.stock]
        .sort((a, b) => a.itemId.localeCompare(b.itemId))
        .map((l) => (
          <li
            key={l.id}
            className="rounded border border-slate-edge bg-slate-raised/40 p-1.5 text-[11px]"
            style={{ boxShadow: `inset 3px 0 0 ${l.sabotage !== 'NONE' ? STATUS.warn : WORKSHOP_COLOR[CATALOG[l.itemId].workshop as WorkshopId] ?? '#8b909c'}` }}
          >
            <div className="flex items-center gap-1.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded" style={{ background: `${WORKSHOP_COLOR[CATALOG[l.itemId].workshop as WorkshopId] ?? '#8b909c'}22` }}>
                <ItemIcon id={l.itemId} size={26} />
              </span>
              <span className="flex-1 truncate font-semibold">{lotName(l.itemId, l.quality)}</span>
              <span className="rounded-full bg-slate-raised px-2 font-mono text-xs font-bold text-parchment ring-1 ring-slate-edge">×{l.qty}</span>
            </div>
            {(() => {
              const for_ = game.contracts.filter((c) => c.itemId === l.itemId && (c.accepted || c.express) && c.delivered < c.qty);
              if (!for_.length) return <div className="mt-0.5 text-[10px] text-ash/70">{L('Žádná podepsaná zakázka na tento výrobek.', "No signed order for this product.")}</div>;
              return (
                <div className="mt-1 flex flex-wrap gap-1">
                  {for_.map((c) => (
                    <Pill key={c.id} color={c.faction === 'EMPIRE' ? '#cf4f3c' : '#24a89a'}>
                      📦 {c.express ? '⚡ ' : ''}
                      {FACTION_INFO[c.faction].short} · {c.qty - c.delivered} {L('ks', 'pcs')}
                    </Pill>
                  ))}
                </div>
              );
            })()}
            <div className="mt-0.5 flex items-center gap-1">
              <span className="font-mono text-[10px] text-ash">#{l.id}</span>
              <LotTags quality={l.quality} sabotage={l.sabotage} />
              <span className="ml-auto text-[10px] text-ash">
                {l.craftedBy ? `${l.craftedBy}, ` : ''}{L('den', 'day')} {l.createdDay}
              </span>
            </div>
            {open && townBuys(l.itemId) && (
              <div className="mt-1 flex flex-wrap items-center justify-end gap-1">
                {townQty(game, l) > 0 ? (
                  <>
                    {l.sabotage === 'NONE' && (
                      <Btn small variant="alliance" onClick={() => run((s) => sellToTown(s, l.id, false), 'coins')} title={L('Poctivý prodej měšťanům. Válku nemění, pověst ve městě roste.', 'An honest sale to the townsfolk. It does not move the war, your name in town grows.')}>
                        🏘 {L('Městu', 'To town')} {townQty(game, l)} {L('ks', 'pcs')} · {fmt(townQuote(game, l, false))}
                      </Btn>
                    )}
                    <Btn
                      small
                      variant="warn"
                      onClick={() => run((s) => sellToTown(s, l.id, true), 'coins')}
                      title={
                        l.sabotage !== 'NONE'
                          ? L('Sabotované zboží měšťanům = vždy podvod. Když praskne, cech vás pokutuje a pověst padá.', 'Sabotaged goods sold to townsfolk are always a cheat. If they break, the guild fines you and your name falls.')
                          : L('Lehčí váha a náhražka za standard: +35 % peněz, ale pověst klesá a každý další podvod je riskantnější.', 'Light weight and substitutes passed off as standard: +35 % money, but your name drops and every further cheat is riskier.')
                      }
                    >
                      🤥 {L('Šidit', 'Cheat')} · {fmt(townQuote(game, l, true))} <span className="ml-0.5 font-mono text-[9px]">🔍{Math.round(cheatRisk(game, l) * 100)}%</span>
                    </Btn>
                  </>
                ) : (
                  <span className="text-[10px] text-ash">{L('🏘 Město dnes už nakoupilo, zítra zase.', '🏘 The town has bought enough today, again tomorrow.')}</span>
                )}
              </div>
            )}
            {!bmClosed && (
              <div className="mt-1 flex items-center justify-end gap-1">
                {fence === l.id ? (
                  <>
                    <span className="text-[10px] text-ash">{L(`Šklíba nabízí ${fmt(blackMarketQuote(game, l))} zl., +2 podezření u obou…`, `Šklíba offers ${fmt(blackMarketQuote(game, l))} g, +2 suspicion with both…`)}</span>
                    <Btn small onClick={() => setFence(null)}>
                      {L('Ne', "No")}
                    </Btn>
                    <Btn
                      small
                      variant="warn"
                      onClick={() => {
                        setFence(null);
                        run((s) => sellToBlackMarket(s, l.id), 'coins');
                      }}
                    >
                      {L('Prodat', "Sell")}
                    </Btn>
                  </>
                ) : (
                  <Btn small onClick={() => setFence(l.id)} title={L("Pašerák Šklíba vezme celou šarži za ~60 % ceny. Zboží skončí v arzenálu náhodné armády.", "Šklíba the smuggler takes the whole batch for ~60 % of the price. The goods end up in a random army's arsenal.")}>
                    🕯 {L('Černý trh', 'Black market')} · {fmt(blackMarketQuote(game, l))}
                  </Btn>
                )}
              </div>
            )}
          </li>
        ))}
    </ul>
  );
}

/** Městský trh: reputation, what the town still buys today and what it wants. */
function TownCard({ game }: { game: GameState }) {
  const t = townState(game);
  const open = townOpen(game);
  const c = t.rep >= 60 ? STATUS.good : t.rep >= 35 ? STATUS.warn : STATUS.bad;
  return (
    <div className="rounded border p-1.5 text-[10px] tab:text-[11px]" style={{ borderColor: `${c}55`, background: `${c}0d`, boxShadow: `inset 3px 0 0 ${c}` }}>
      <div className="flex items-center gap-1.5">
        <span aria-hidden>🏘</span>
        <b className="text-parchment">{L('Městský trh', 'Town market')}</b>
        <span className="ml-auto font-mono" style={{ color: c }} title={L('Pověst ve městě: poctivost zvedá, šizení sráží. Určuje cenu.', 'Your name in town: honesty raises it, cheating knocks it down. It sets the price.')}>
          {L('pověst', 'reputation')} {Math.round(t.rep)}
        </span>
        <span className="font-mono text-ash">· {L('dnes koupí', 'buys today')} {Math.floor(t.demand)} {L('ks', 'pcs')}</span>
      </div>
      <p className="mt-0.5 text-ash">
        {open
          ? L(
              'Měšťané kupují jen běžné zbraně a zásoby: čepele, halapartny, kuše, masti a zimní výstroj. Prodej městu válku nemění, takže si vyděláte, i když frontu necháte být. Šizení vynese víc, ale každý podvod je riskantnější.',
              'Townsfolk only buy everyday arms and supplies: blades, halberds, crossbows, salves and winter gear. Selling to the town never moves the war, so you earn while leaving the front alone. Cheating pays more, but every cheat is riskier.',
            )
          : L(`Cech vás po podvodech na trh nepustí. Pověst se každý den vrací o bod; trh se otevře od ${TOWN.closedBelow}.`, `After your cheating the guild bars you from the market. Your name recovers a point a day; the market reopens at ${TOWN.closedBelow}.`)}
      </p>
    </div>
  );
}
