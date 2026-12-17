// Výsady vítěze: what the side holding most territory pays you, and what it takes.
import { FACTION_INFO } from '../engine/campaign';
import { PRIVILEGE, PRIVILEGE_NAME, nodesHeld, privilegeOffer } from '../engine/privilege';
import type { GameState } from '../engine/types';
import { CHART } from '../art/charts';
import { STATUS } from '../theme';

export function PrivilegeCard({ game }: { game: GameState }) {
  const o = privilegeOffer(game);
  const gold = '#f2c14e';
  if (!o) {
    const e = nodesHeld(game, 'EMPIRE');
    const a = nodesHeld(game, 'ALLIANCE');
    return (
      <div className="rounded border border-dashed border-slate-edge p-1.5 text-[10px] text-ash tab:text-[11px]">
        <span aria-hidden>👑</span> <b className="text-parchment">Výsady vítěze:</b> zatím nikdo nedrží většinu ({e} : {a}). Strana se {PRIVILEGE.minNodes}+ územími a důvěrou {PRIVILEGE.minTrust}+ vám bude platit denní výsadu a přidávat k cenám zakázek. Válku tak můžete držet i u kraje mapy, ale blíž k pádu hlavního města.
      </div>
    );
  }
  const fc = CHART[o.faction];
  return (
    <div className="rounded border p-1.5 text-[10px] tab:text-[11px]" style={{ borderColor: o.active ? `${gold}88` : `${fc}55`, background: o.active ? `${gold}12` : `${fc}0d`, boxShadow: `inset 3px 0 0 ${fc}` }}>
      <div className="flex items-center gap-1.5">
        <span aria-hidden>👑</span>
        <b style={{ color: o.active ? gold : fc }}>{PRIVILEGE_NAME[o.faction]}</b>
        <span className="flex gap-0.5" aria-label={`stupeň ${o.level} ze 3`}>
          {[1, 2, 3].map((l) => (
            <span key={l} className="inline-block h-2 w-2 rotate-45" style={{ background: l <= o.level ? (o.active ? gold : fc) : '#2e3442' }} />
          ))}
        </span>
        <span className="ml-auto font-mono" style={{ color: o.active ? STATUS.good : STATUS.muted }}>
          {o.active ? 'platí' : 'neaktivní'}
        </span>
      </div>
      <p className="mt-0.5 text-parchment/90">
        {FACTION_INFO[o.faction].short} drží {o.nodes} ze 7 území: <b style={{ color: gold }}>+{o.stipend} zl. denně</b> a zakázky +{Math.round(o.priceBonus * 100)} %.
      </p>
      {!o.active && <p style={{ color: STATUS.warn }}>Chybí důvěra: ještě +{o.missingTrust} (potřeba {PRIVILEGE.minTrust}).</p>}
      <p className="text-ash">Čím víc území vítěz drží, tím vyšší výsada. Při 6 územích ale stojí u bran hlavního města soupeře.</p>
    </div>
  );
}
