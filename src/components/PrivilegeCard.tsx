// Výsady vítěze: what the side holding most territory pays you, and what it takes.
import { FACTION_INFO } from '../engine/campaign';
import { PRIVILEGE, PRIVILEGE_NAME, nodesHeld, privilegeOffer } from '../engine/privilege';
import type { GameState } from '../engine/types';
import { CHART } from '../art/charts';
import { STATUS } from '../theme';
import { InfoTip } from './ui';
import { L, isEn } from '../i18n';

export function PrivilegeCard({ game }: { game: GameState }) {
  const o = privilegeOffer(game);
  const gold = '#ffcc4d';
  if (!o) {
    const e = nodesHeld(game, 'EMPIRE');
    const a = nodesHeld(game, 'ALLIANCE');
    return (
      <div className="rounded border border-dashed border-slate-edge p-1.5 text-[10px] text-ash tab:text-[11px]">
        <span aria-hidden>👑</span> <b className="text-parchment">{L('Výsady vítěze:', "Winner's privileges:")}</b>{' '}
        {isEn ? (
          <>nobody holds a majority yet ({e} : {a}). A side with {PRIVILEGE.minNodes}+ territories and trust {PRIVILEGE.minTrust}+ will pay you a daily privilege and add to order prices. So you can hold the war near the edge of the map too, but closer to a capital falling.</>
        ) : (
          <>zatím nikdo nedrží většinu ({e} : {a}). Strana se {PRIVILEGE.minNodes}+ územími a důvěrou {PRIVILEGE.minTrust}+ vám bude platit denní výsadu a přidávat k cenám zakázek. Válku tak můžete držet i u kraje mapy, ale blíž k pádu hlavního města.</>
        )}
      </div>
    );
  }
  const fc = CHART[o.faction];
  return (
    <div className="rounded border p-1.5 text-[10px] tab:text-[11px]" style={{ borderColor: o.active ? `${gold}88` : `${fc}55`, background: o.active ? `${gold}12` : `${fc}0d`, boxShadow: `inset 3px 0 0 ${fc}` }}>
      <div className="flex items-center gap-1.5">
        <span aria-hidden>👑</span>
        <b style={{ color: o.active ? gold : fc }}>{PRIVILEGE_NAME[o.faction]}</b>
        <span className="flex gap-0.5" aria-label={L(`stupeň ${o.level} ze 3`, `level ${o.level} of 3`)}>
          {[1, 2, 3].map((l) => (
            <span key={l} className="inline-block h-2 w-2 rotate-45" style={{ background: l <= o.level ? (o.active ? gold : fc) : '#2f3b55' }} />
          ))}
        </span>
        <span className="ml-auto font-mono" style={{ color: o.active ? STATUS.good : STATUS.muted }}>
          {o.active ? L('platí', 'active') : L('neaktivní', 'inactive')}
        </span>
      </div>
      <p className="mt-0.5 text-parchment/90">
        {FACTION_INFO[o.faction].short} {L('drží', 'holds')} {o.nodes} {L('ze 7 území', 'of 7 territories')}: <b style={{ color: gold }}>+{o.stipend} {L('zl. denně', 'g a day')}</b> {L('a zakázky', 'and orders')} +{Math.round(o.priceBonus * 100)} %.
      </p>
      {!o.active && <p style={{ color: STATUS.warn }}>{L('Chybí důvěra: ještě +', 'Trust missing: another +')}{o.missingTrust} ({L('potřeba', 'need')} {PRIVILEGE.minTrust}).</p>}
      <div className="text-ash">{L('Výsada roste s územím vítěze.', 'The privilege grows with the winner\'s territory.')}<InfoTip>{L('Čím víc území vítěz drží, tím vyšší výsada. Při 6 územích ale stojí u bran hlavního města soupeře.', "The more territory the winner holds, the higher the privilege. But at 6 territories they stand at the gates of the rival's capital.")}</InfoTip></div>
    </div>
  );
}
