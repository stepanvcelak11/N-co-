// Městský trh UI shared by the Town view and the Manufactory stock list.
import { sellToTown } from '../engine/simulation';
import { TOWN, cheatRisk, townOpen, townQty, townQuote, townState } from '../engine/town';
import type { GameState, Lot } from '../engine/types';
import { useGame } from '../store/gameStore';
import { Btn, InfoTip, fmt } from './ui';
import { STATUS } from '../theme';
import { L } from '../i18n';
import { PathLock, isLocked } from './PathLock';

/** Honest / cheat buttons for one stock lot the town buys. */
export function TownSellButtons({ game, lot: l }: { game: GameState; lot: Lot }) {
  const run = useGame((s) => s.run);
  if (isLocked(game, 'MERCHANT')) return null;
  return (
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
                      🤥 {L('Šidit', 'Cheat')} · {fmt(townQuote(game, l, true))} <span className="ml-0.5 font-mono text-[10px]">🔍{Math.round(cheatRisk(game, l) * 100)}%</span>
                    </Btn>
                  </>
                ) : (
                  <span className="text-[10px] text-ash">{L('🏘 Město dnes už nakoupilo, zítra zase.', '🏘 The town has bought enough today, again tomorrow.')}</span>
                )}
              </div>
  );
}

/** Městský trh: reputation, what the town still buys today and what it wants. */
export function TownCard({ game }: { game: GameState }) {
  if (isLocked(game, 'MERCHANT')) return <PathLock path="MERCHANT" compact what={L('Městský trh je zamčený', 'The town market is locked')} />;
  return <TownCardOpen game={game} />;
}

function TownCardOpen({ game }: { game: GameState }) {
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
      {open ? (
        <div className="mt-0.5 text-ash">
          {L('Běžné zboží pro měšťany. Válku nemění.', 'Everyday goods for townsfolk. Never moves the war.')}
          <InfoTip>
            {L(
              'Měšťané kupují jen běžné zbraně a zásoby: čepele, halapartny, kuše, masti a zimní výstroj. Prodej městu válku nemění, takže si vyděláte, i když frontu necháte být. Šizení vynese víc, ale každý podvod je riskantnější.',
              'Townsfolk only buy everyday arms and supplies: blades, halberds, crossbows, salves and winter gear. Selling to the town never moves the war, so you earn while leaving the front alone. Cheating pays more, but every cheat is riskier.',
            )}
          </InfoTip>
        </div>
      ) : (
        <p className="mt-0.5 text-ash">{L(`Cech vás po podvodech na trh nepustí. Pověst se každý den vrací o 2 body; trh se otevře od ${TOWN.closedBelow}.`, `After your cheating the guild bars you from the market. Your name recovers 2 points a day; the market reopens at ${TOWN.closedBelow}.`)}</p>
      )}
    </div>
  );
}
