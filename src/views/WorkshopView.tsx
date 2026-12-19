import { useEffect, useMemo, useState } from 'react';
import { SkillPerks } from '../components/SkillPerks';
import {
  CATALOG,
  QUALITY_INFO,
  RESOURCE_INFO,
  SABOTAGE_INFO,
  STAGE_INFO,
  WORKSHOP_CAPACITY,
  WORKSHOP_INFO,
  contextMultiplier,
  lotName,
  materialCostAtPrices,
  scaledMaterials,
} from '../engine/catalog';
import { FACTION_INFO, nodes, enemyOf } from '../engine/campaign';
import { TRAIT_INFO, todaysStage } from '../engine/economy';
import { buyMaterial, cancelOrder, capacityOf, enqueueBatches, masterOf, prodDays, productionPlan, sellToBlackMarket, upgradeWorkshop, queueMax, upgradeCostOf } from '../engine/simulation';
import { townBuys, townOpen } from '../engine/town';
import { TownCard, TownSellButtons } from '../components/TownMarket';
import { isLocked } from '../components/PathLock';
import { BLACK_MARKET, blackMarketQuote } from '../engine/rival';
import type { Faction, GameState, ItemId, Quality, Resource, Sabotage, WorkshopId } from '../engine/types';
import { ITEM_IDS } from '../engine/catalog';
import { WORKSHOPS } from '../engine/types';
import { useGame } from '../store/gameStore';
import { isKnown, techState, workshopOpen } from '../engine/tech';
import { TechTree } from '../components/TechTree';
import { ItemIcon, ResourceIcon, WorkshopIcon, Coin } from '../art/icons';
import { MasterAvatar } from '../art/portraits';
import { Ring } from '../art/charts';
import { Btn, Empty, InfoTip, Panel, Pill, Seg, Tag, cx, fmt } from '../components/ui';
import { RESOURCE_COLOR, ROLE_COLOR, STATUS, WORKSHOP_COLOR } from '../theme';
import { L, GOLD, days } from '../i18n';

/** Glowing hearth behind the workshop icon: hot when working, ash-grey when idle.
 *  Deliberately static: any continuous animation here (CSS or SMIL) made some Android
 *  GPUs show corrupted / stale raster tiles across the whole workshop view. */
function Hearth({ ws, active, blocked }: { ws: WorkshopId; active: boolean; blocked: boolean }) {
  const hot = active && !blocked;
  const gid = `hearth-${ws}`;
  return (
    <div
      className="relative grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-full tab:h-16 tab:w-16"
      style={{
        background: `radial-gradient(circle at 50% 35%, ${WORKSHOP_COLOR[ws]}${hot ? '55' : '2a'}, #120b06 78%)`,
        boxShadow: `0 0 0 2px #0d0804, 0 0 0 3px ${WORKSHOP_COLOR[ws]}${hot ? '' : '77'}, inset 0 2px 3px #fff2, inset 0 -6px 10px #000a${hot ? `, 0 0 18px -2px ${WORKSHOP_COLOR[ws]}` : ''}`,
      }}
    >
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
          <ellipse cx="28" cy="54" rx="18" ry="4" fill="#4a3420" />
        )}
      </svg>
      <WorkshopIcon id={ws} size={34} className={cx('relative drop-shadow-[0_2px_2px_#000]', !active && 'opacity-80 saturate-50')} />
      {blocked && <div className="absolute inset-0 grid place-items-center rounded-md bg-empire/40 text-lg">⛓</div>}
    </div>
  );
}

export const QUALITY_COLOR: Record<Quality, string> = { STANDARD: '#d2be96', MASTERWORK: '#e8b04a', SUBSTITUTE: '#9b7b5c' };

export function LotTags({ quality, sabotage }: { quality: Quality; sabotage: Sabotage }) {
  return (
    <span className="inline-flex flex-wrap gap-0.5">
      <Tag color={QUALITY_COLOR[quality]}>{QUALITY_INFO[quality].name}</Tag>
      {sabotage !== 'NONE' && (
        <Tag color="#f08a24" title={SABOTAGE_INFO[sabotage].desc}>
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
    <div className="flex items-center gap-1 text-[10px]" style={{ color: rc }} title={L(`${label} ×${m.toFixed(2)} pro dnešní fázi`, `${label} ×${m.toFixed(2)} for today's phase`)}>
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
  return m >= 1.35 ? '#7fd1a8' : m >= 1.05 ? '#e8b04a' : m >= 0.8 ? '#d2be96' : '#d48a80';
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
            <span className="flex gap-0.5" title={L(`Úroveň ${w.level} · ${capacityOf(game, w.id)} ks najednou`, `Level ${w.level} · ${capacityOf(game, w.id)} pcs at once`)}>
              {[1, 2, 3].map((l) => (
                <span key={l} className="h-2 w-2 rotate-45 border" style={l <= w.level ? { borderColor: wc, background: wc } : { borderColor: '#6b4e2c' }} />
              ))}
            </span>
            {blocked && <Tag color="#ee5f4c">{L('stojí', "idle")}</Tag>}
            {!open && <Tag color="#d2be96">{L('🔒 zavřeno', "🔒 closed")}</Tag>}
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
                    <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${m.loyalty}%`, background: m.loyalty < 35 ? '#ef5a44' : m.loyalty < 55 ? '#f08a24' : '#1fc4ae' }} />
                  </span>
                </span>
              </>
            ) : (
              <span>
                {L('Dávka', 'Batch')} <b className="text-parchment">{capacityOf(game, w.id)} {L('ks', 'pcs')}</b> · {L('fronta', 'queue')} <b className="text-parchment">{w.queue.length}/{queueMax(game)}</b>
              </span>
            )}
          </div>
        </div>
        {open && w.level < 3 && (
          <Btn
            small
            className="ml-auto"
            onClick={() => run((s) => upgradeWorkshop(s, ws), 'hammer')}
            disabled={game.gold < upgradeCostOf(game, w.id)}
            title={L(`Rozšířit na úroveň ${w.level + 1}: dávka ${capacityOf(game, w.id)} → ${WORKSHOP_CAPACITY[w.level + 1] + capacityOf(game, w.id) - WORKSHOP_CAPACITY[w.level]} ks`, `Expand to level ${w.level + 1}: batch ${capacityOf(game, w.id)} → ${WORKSHOP_CAPACITY[w.level + 1] + capacityOf(game, w.id) - WORKSHOP_CAPACITY[w.level]} pcs`)}
          >
            ⇧ {WORKSHOP_CAPACITY[w.level + 1] + capacityOf(game, w.id) - WORKSHOP_CAPACITY[w.level]} {L('ks', 'pcs')} · {fmt(upgradeCostOf(game, w.id))}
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
              <Ring value={o.daysTotal - o.daysRemaining} max={o.daysTotal} size={30} color={o.sabotage !== 'NONE' ? '#f08a24' : wc}>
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
  const doneIn = plan.busy + plan.batches * prodDays(game, current);
  const mats = scaledMaterials(current, quality, sabotage, q, game);
  const missing = (Object.entries(mats) as [Resource, number][]).filter(([r, n]) => game.materials[r] < n);
  const missingCost = missing.reduce((s, [r, n]) => s + (n - game.materials[r]) * game.prices[r], 0);
  const op = game.operation;
  const stage = todaysStage(game);
  const node = nodes(game)[op.nodeId];
  const def = CATALOG[current];
  const master = masterOf(game, ws);
  const unitCost = materialCostAtPrices(scaledMaterials(current, quality, 'NONE', 1, game), game.prices);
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
    <div className="grid h-full min-h-0 grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-1.5 p-1.5 tab:grid-cols-[minmax(0,45fr)_minmax(0,55fr)] tab:gap-2 tab:p-2">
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
        <SkillPerks game={game} area="ws" />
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
                          {!research && <span className="ml-0.5 inline-block h-1.5 w-1.5 rounded-full align-middle" style={{ background: '#ffcc4d' }} />}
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
            <div className="rounded border border-slate-edge bg-[#1a1009] px-2 py-1 text-[10px] text-ash tab:text-[11px]">
              {L('Dnes', 'Today')}: <span className="text-brass">{STAGE_INFO[stage].name}</span> {L('u', 'at')} {node.name} · {L('útočí', 'attacking')}{' '}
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
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded border border-slate-edge bg-[#1a1009] grayscale">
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
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded border border-slate-edge bg-[#1a1009]">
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
                          {stockCount(id) > 0 && <Tag color="#d2be96">{L('sklad ', "stock ")} {stockCount(id)}</Tag>}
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
                  { value: 'MASTERWORK', label: L('★ Mistrovská', "★ Masterwork"), color: '#ffcc4d' },
                  { value: 'SUBSTITUTE', label: L('▼ Náhražka', "▼ Substitute"), color: '#c79a6b' },
                ]}
              />
              <p className="mt-0.5 text-[10px] text-ash">
                {quality === 'MASTERWORK' && L('150 % surovin · výkon ×1.35 · cena ×1.4 · +4 důvěry při dodání', "150 % materials · power ×1.35 · price ×1.4 · +4 trust on delivery")}
                {quality === 'STANDARD' && L('100 % surovin · poctivá práce', "100 % materials · honest work")}
                {quality === 'SUBSTITUTE' && L('60 % surovin · výkon ×0.8 · plná cena · riziko +5 podezření', "60 % materials · power ×0.8 · full price · risk +5 suspicion")}
              </p>
            </div>
            {!isLocked(game, 'SABOTEUR') && <div data-tut="sabotage">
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
            </div>}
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
            <div className="flex flex-wrap items-center gap-1 rounded border border-slate-edge bg-[#1a1009] px-1.5 py-1 text-[10px] text-ash tab:text-[11px]" data-tut="batches">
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
            {(() => {
              const pd = prodDays(game, current);
              const lvl = game.workshops[ws].level;
              const perDay = Math.round((cap / pd) * 10) / 10;
              const upCost = lvl < 3 ? upgradeCostOf(game, ws) : 0;
              return (
                <div className="text-[10px] text-ash tab:text-[11px]" data-tut="throughput">
                  ⚙ {L('Výkon', 'Output')}: <b className="text-parchment">~{perDay} {L('ks za den', 'pcs a day')}</b>
                  <InfoTip>
                    {L(
                      `${WORKSHOP_INFO[ws].name} dělá jednu dávku ${cap} ks najednou, ${CATALOG[current].short.toLowerCase()} trvají ${days(pd)} na dávku. Dávky jedné dílny jdou za sebou; různé dílny pracují souběžně.`,
                      `${WORKSHOP_INFO[ws].name} makes one batch of ${cap} pcs at a time, ${CATALOG[current].short.toLowerCase()} take ${days(pd)} per batch. One workshop's batches run one after another; different workshops work at the same time.`,
                    )}{' '}
                    {lvl < 3
                      ? L(
                          `Rychleji: ⇧ rozšíření dílny za ${fmt(upCost)} zl. → ${WORKSHOP_CAPACITY[lvl + 1]} ks na dávku.`,
                          `Faster: ⇧ expand the workshop for ${fmt(upCost)} g → ${WORKSHOP_CAPACITY[lvl + 1]} pcs per batch.`,
                        )
                      : L('Dílna je rozšířená na maximum.', 'The workshop is fully expanded.')}
                  </InfoTip>
                </div>
              );
            })()}
            <div className="flex flex-wrap gap-1">
              {(Object.entries(mats) as [Resource, number][]).map(([r, n]) => {
                const have = game.materials[r];
                const short = Math.max(0, n - have);
                return (
                  <span
                    key={r}
                    data-mat={r}
                    className="flex items-center gap-1.5 rounded-md py-0.5 pl-0.5 pr-1.5 text-[11px]"
                    style={{ background: short ? '#ff5f4f1c' : `${RESOURCE_COLOR[r]}14`, boxShadow: `inset 0 0 0 1px ${short ? '#ff5f4f' : `${RESOURCE_COLOR[r]}55`}` }}
                    title={L(`${RESOURCE_INFO[r].name}: potřeba ${n}, skladem ${have}${short ? `, chybí ${short}` : ''}`, `${RESOURCE_INFO[r].name}: need ${n}, in stock ${have}${short ? `, ${short} missing` : ''}`)}
                  >
                    <ResourceIcon id={r} size={20} />
                    <span className="font-semibold" style={{ color: RESOURCE_COLOR[r] }}>
                      {RESOURCE_INFO[r].name}
                    </span>
                    <span className="flex items-baseline gap-0.5 text-parchment">
                      <span className="text-[9px] uppercase tracking-wide text-ash">{L('potřeba', 'need')}</span>
                      <b className="font-mono text-[12px]">{n}</b>
                    </span>
                    <span className="flex items-baseline gap-0.5">
                      <span className="text-[9px] uppercase tracking-wide text-ash">{L('máte', 'have')}</span>
                      <b className="font-mono text-[12px]" style={{ color: short ? '#ff8a7a' : '#5fe0a0' }}>
                        {have}
                      </b>
                    </span>
                    {short > 0 ? (
                      <span className="rounded px-1 font-mono text-[10px] font-bold text-white" style={{ background: '#d8432f' }}>
                        {L(`chybí ${short}`, `${short} short`)}
                      </span>
                    ) : (
                      <span className="text-[11px]" style={{ color: '#5fe0a0' }} aria-hidden>
                        ✓
                      </span>
                    )}
                  </span>
                );
              })}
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
            {game.workshops[ws].queue.length >= queueMax(game) && <p className="text-[10px] text-warn">{L(`Fronta dílny je plná (${queueMax(game)} zakázky).`, `The workshop queue is full (${queueMax(game)} orders).`)}</p>}
          </div>
        ) : (
          <StockList game={game} />
        )}
      </Panel>
    </div>
  );
}

/** Černý trh (Smuggler path): who buys, for how much, and where the button is. */
function BlackMarketCard({ game }: { game: GameState }) {
  if (isLocked(game, 'SMUGGLER')) return null;
  const c = '#c08cff';
  const heat = Math.max(0.3, 1 - (game.flags.blackMarketHeat ?? 0) * BLACK_MARKET.saturation);
  const closed = game.flags.smugglerEnemy ? L('Šklíba s vámi od udání nemluví.', 'Šklíba won’t talk to you since the denunciation.') : game.lastStand ? L('Město je uzavřené.', 'The town is sealed off.') : '';
  return (
    <div data-black-market className="rounded border p-1.5 text-[10px] tab:text-[11px]" style={{ borderColor: `${c}66`, background: `linear-gradient(110deg, ${c}1c, transparent 65%)`, boxShadow: `inset 3px 0 0 ${c}` }}>
      <div className="flex items-center gap-1.5">
        <span aria-hidden>🕯</span>
        <b className="text-parchment">{L('Černý trh', 'Black market')}</b>
        <span className="text-ash">· {L('pašerák Šklíba', 'Šklíba the smuggler')}</span>
        {!closed && (
          <span className="ml-auto font-mono" style={{ color: heat < 0.8 ? STATUS.warn : c }} title={L('Každý prodej na pár dní srazí Šklíbovu nabídku; zase se zotaví.', 'Every sale lowers Šklíba’s offer for a few days; it recovers.')}>
            {L('ceny', 'prices')} {Math.round(heat * 100)} %
          </span>
        )}
      </div>
      {closed ? (
        <div className="mt-0.5" style={{ color: STATUS.bad }}>
          ⛔ {closed}
        </div>
      ) : (
        <div className="mt-0.5 text-ash">
          {L(
            `Koupí od vás celou šarži kdykoliv, i sabotovanou, za ~${Math.round(BLACK_MARKET.ratio * 100)} % ceny. Zboží skončí u náhodné armády, obě strany vás podezírají o +${BLACK_MARKET.rumourSuspicion} víc. Cena je u každé šarže níže (🕯) — klepněte na ni a zvolte Černý trh.`,
            `Buys a whole batch from you any time, sabotaged too, for ~${Math.round(BLACK_MARKET.ratio * 100)} % of the price. The goods end up with a random army, both sides suspect you +${BLACK_MARKET.rumourSuspicion} more. Each batch below shows the price (🕯) — tap it and choose Black market.`,
          )}
        </div>
      )}
    </div>
  );
}

function StockList({ game }: { game: GameState }) {
  const run = useGame((s) => s.run);
  const [fence, setFence] = useState<number | null>(null);
  const [pick, setPick] = useState<number | null>(null);
  const bmClosed = !!game.flags.smugglerEnemy || !!game.lastStand || isLocked(game, 'SMUGGLER');
  const open = townOpen(game);
  if (!game.stock.length)
    return (
      <div className="space-y-1.5">
        <TownCard game={game} />
        <BlackMarketCard game={game} />
        <Empty>{L('Sklad je prázdný. Hotové šarže se objeví ráno po dokončení výroby.', "The stock is empty. Finished batches appear the morning after production completes.")}</Empty>
      </div>
    );
  const lots = [...game.stock].sort((a, b) => a.itemId.localeCompare(b.itemId) || a.id - b.id);
  const sel = lots.find((l) => l.id === pick) ?? null;
  return (
    <div className="space-y-1.5">
      <TownCard game={game} />
      <BlackMarketCard game={game} />
      <ul className="grid grid-cols-3 gap-1.5 sm:grid-cols-4 desk:grid-cols-5">
        {lots.map((l) => {
          const wc = WORKSHOP_COLOR[CATALOG[l.itemId].workshop as WorkshopId] ?? '#d2be96';
          const orders = game.contracts.filter((c) => c.itemId === l.itemId && (c.accepted || c.express) && c.delivered < c.qty);
          const on = pick === l.id;
          return (
            <li key={l.id}>
              <button
                type="button"
                onClick={() => setPick(on ? null : l.id)}
                aria-pressed={on}
                title={`${lotName(l.itemId, l.quality)} ×${l.qty}`}
                className={cx('relative flex h-full w-full flex-col items-center gap-0.5 rounded border p-1 pt-1.5 text-center', on ? 'border-brass bg-brass/10' : 'border-slate-edge bg-[#1a1009] hover:border-brass/60')}
                style={{ boxShadow: `inset 0 3px 0 ${l.sabotage !== 'NONE' ? STATUS.warn : wc}` }}
              >
                <span className="grid h-10 w-10 place-items-center rounded" style={{ background: `${wc}22` }}>
                  <ItemIcon id={l.itemId} size={30} />
                </span>
                <span className="absolute right-1 top-1 rounded-full bg-coal px-1.5 font-mono text-[11px] font-bold text-parchment ring-1 ring-slate-edge">×{l.qty}</span>
                <span className="w-full truncate text-[10px] font-semibold leading-tight text-parchment tab:text-[11px]">{CATALOG[l.itemId].short}</span>
                {!bmClosed && (
                  <span className="font-mono text-[10px] leading-none" style={{ color: '#d8c2ff' }} title={L('Šklíba za celou šarži', 'Šklíba for the whole batch')}>
                    🕯 {fmt(blackMarketQuote(game, l))}
                  </span>
                )}
                <span className="flex min-h-[14px] flex-wrap items-center justify-center gap-0.5">
                  <LotTags quality={l.quality} sabotage={l.sabotage} />
                  {orders.map((c) => (
                    <span key={c.id} className="h-2.5 w-2.5 rounded-full ring-1 ring-black" style={{ background: c.faction === 'EMPIRE' ? '#ef5a44' : '#1fc4ae' }} title={L(`Čeká zakázka ${FACTION_INFO[c.faction].short}`, `${FACTION_INFO[c.faction].short} order waiting`)} />
                  ))}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {sel ? (
        <div className="rounded border border-brass/60 bg-[#1a1009] p-1.5 text-[11px]">
          <div className="flex items-center gap-1.5">
            <ItemIcon id={sel.itemId} size={24} />
            <span className="flex-1 truncate font-semibold">{lotName(sel.itemId, sel.quality)}</span>
            <span className="font-mono text-ash">×{sel.qty}</span>
          </div>
          {(() => {
            const for_ = game.contracts.filter((c) => c.itemId === sel.itemId && (c.accepted || c.express) && c.delivered < c.qty);
            if (!for_.length) return <div className="mt-0.5 text-[10px] text-ash">{L('Žádná podepsaná zakázka na tento výrobek.', 'No signed order for this product.')}</div>;
            return (
              <div className="mt-1 flex flex-wrap gap-1">
                {for_.map((c) => (
                  <Pill key={c.id} color={c.faction === 'EMPIRE' ? '#ef5a44' : '#1fc4ae'}>
                    📦 {c.express ? '⚡ ' : ''}
                    {FACTION_INFO[c.faction].short} · {c.qty - c.delivered} {L('ks', 'pcs')}
                  </Pill>
                ))}
              </div>
            );
          })()}
          {open && townBuys(sel.itemId, game) && <TownSellButtons game={game} lot={sel} />}
          {!bmClosed && (
            <div className="mt-1 flex items-center justify-end gap-1">
              {fence === sel.id ? (
                <>
                  <span className="text-[10px] text-ash">{L(`Šklíba nabízí ${fmt(blackMarketQuote(game, sel))} zl., +2 podezření u obou…`, `Šklíba offers ${fmt(blackMarketQuote(game, sel))} g, +2 suspicion with both…`)}</span>
                  <Btn small onClick={() => setFence(null)}>
                    {L('Ne', 'No')}
                  </Btn>
                  <Btn
                    small
                    variant="warn"
                    onClick={() => {
                      setFence(null);
                      setPick(null);
                      run((s) => sellToBlackMarket(s, sel.id), 'coins');
                    }}
                  >
                    {L('Prodat', 'Sell')}
                  </Btn>
                </>
              ) : (
                <Btn small onClick={() => setFence(sel.id)} title={L('Pašerák Šklíba vezme celou šarži za ~60 % ceny. Zboží skončí v arzenálu náhodné armády.', "Šklíba the smuggler takes the whole batch for ~60 % of the price. The goods end up in a random army's arsenal.")}>
                  🕯 {L('Černý trh', 'Black market')} · {fmt(blackMarketQuote(game, sel))}
                </Btn>
              )}
            </div>
          )}
        </div>
      ) : (
        <p className="text-center text-[10px] text-ash">{!bmClosed && !isLocked(game, 'MERCHANT')
            ? L('Klepněte na šarži pro prodej ve městě nebo na černém trhu. Tečka = čeká na ni zakázka.', 'Tap a batch to sell it in town or on the black market. Dot = an order is waiting for it.')
            : !bmClosed
              ? L('Klepněte na šarži pro prodej na černém trhu. Tečka = čeká na ni zakázka.', 'Tap a batch to sell it on the black market. Dot = an order is waiting for it.')
              : !isLocked(game, 'MERCHANT')
                ? L('Klepněte na šarži pro prodej ve městě. Tečka = čeká na ni zakázka.', 'Tap a batch to sell it in town. Dot = an order is waiting for it.')
                : L('Tečka = na šarži čeká zakázka. Dodáváte v Audienční síni.', 'Dot = an order is waiting for the batch. Deliver in the Audience Hall.')}</p>
      )}
    </div>
  );
}

