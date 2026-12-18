import { describe, it } from 'vitest';
import { HONEST, SHARK, EMPIRE_ONLY, IDLE, BANKER, BALANCER, BALANCER_SHARK, SKILLED_ARMS, SKILLED_DIPLO, SKILLED_SHADOW, SKILLED_INDUSTRY, playGame } from './bot';
import { netWorth } from '../simulation';

describe('balance report', () => {
  it.skipIf(!process.env.BALANCE)('prints outcomes', () => {
    for (const strat of (process.env.ONLY === 'skilled' ? [BALANCER, BALANCER_SHARK, SKILLED_ARMS, SKILLED_DIPLO, SKILLED_SHADOW, SKILLED_INDUSTRY] : [IDLE, HONEST, SHARK, EMPIRE_ONLY, BANKER, BALANCER, BALANCER_SHARK, SKILLED_ARMS, SKILLED_DIPLO, SKILLED_SHADOW, SKILLED_INDUSTRY])) {
      const rows: string[] = [];
      const endings: Record<string, number> = {};
      let nw = 0;
      let known = 0;
      const N = 30;
      for (let seed = 1; seed <= N; seed++) {
        const s = playGame(seed * 7919, strat, 60, undefined, 'MASTER', process.env.GATED !== '0');
        endings[s.ending ?? 'none'] = (endings[s.ending ?? 'none'] ?? 0) + 1;
        nw += netWorth(s);
        known += s.skills?.known.length ?? 0;
        if (seed <= 3 && process.env.ROWS) rows.push(`  seed ${seed}: day ${s.day} ${s.ending} nw=${netWorth(s)} gold=${Math.round(s.gold)} trust E${Math.round(s.factions.EMPIRE.trust)}/A${Math.round(s.factions.ALLIANCE.trust)} susp E${Math.round(s.factions.EMPIRE.suspicion)}/A${Math.round(s.factions.ALLIANCE.suspicion)} treas E${Math.round(s.factions.EMPIRE.treasury)}/A${Math.round(s.factions.ALLIANCE.treasury)} owners ${s.nodeOwner.map((o) => (o ? o[0] : '-')).join('')} op@${s.operation.nodeId} captured=${s.stats.capturedNodes}`);
      }
      console.log(`${strat.name}: avgNW=${Math.round(nw / N)} skills=${(known / N).toFixed(1)} endings=${JSON.stringify(endings)}${rows.length ? '\n' + rows.join('\n') : ''}`);
    }
  });

  it.skipIf(!process.env.BALANCE)('difficulty spread', () => {
    for (const d of ['APPRENTICE', 'MASTER', 'GUILDMASTER', 'IRON'] as const) {
      for (const strat of [HONEST, BALANCER, BALANCER_SHARK]) {
        const endings: Record<string, number> = {};
        let nw = 0;
        for (let seed = 1; seed <= 20; seed++) {
          const s = playGame(seed * 7919, strat, 60, undefined, d);
          endings[s.ending ?? 'none'] = (endings[s.ending ?? 'none'] ?? 0) + 1;
          nw += netWorth(s);
        }
        console.log(`${d}/${strat.name}: avgNW=${Math.round(nw / 20)} ${JSON.stringify(endings)}`);
      }
    }
  });
});
