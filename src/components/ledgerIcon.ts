// Classifies free-text ledger labels into an icon and colour so money
// movements read at a glance (delivery, wages, market, bonds, shady deals...).
import { CHART } from '../art/charts';

export interface LedgerLook {
  icon: string;
  color: string;
}

const RULES: [RegExp, string, string][] = [
  [/^(Impérium|Empire):/, '📦', CHART.EMPIRE],
  [/^(Aliance|Alliance):/, '📦', CHART.ALLIANCE],
  [/^Sázka|Výhra v sázce|^Bet /, '🎲', '#ffcc4d'],
  [/^(Úkol dne|Daily goal)/, '🎯', '#3fd68f'],
  [/^(Městský trh|Town market)/, '🏘', '#2fd4bf'],
  [/Pokuta cechu|Guild fine/, '⚖', '#ff5f4f'],
  [/^(Mzdy|Wages)/, '👷', '#ff8f3a'],
  [/^Nákup:|Spekulativní nákup|Palivo|^Purchase:|Speculative purchase|Fuel/, '🛒', '#9fb4c8'],
  [/^(Nádeník|Labourer)/, '🧺', '#9fb4c8'],
  [/^(Vývoj|Research)/, '🔬', '#6fa8d6'],
  [/^(Výsada|Privilege)/, '👑', '#ffcc4d'],
  [/[Dd]luhopis|^Kupon|[Bb]onds?\b|coupon/, '📜', '#ffcc4d'],
  [/^Prodej|Spekulace|^Sale|Speculation/, '💰', '#ffcc4d'],
  [/^Nástupné|^Prémie|^Protinabídka|stávky|Žoldnéř|^Signing fee|^Bonus|^Counter-offer|[Ss]trike|Mercenar/, '🤝', '#46d690'],
  [/^(Rozšíření|Expansion)/, '🏗', '#c8a05a'],
  [/Zpravodajství|Informace|Dvojitý agent|Tajné jednání|Intelligence|Information|Double agent|Secret talks/, '🕯', '#c08cff'],
  [/Černý trh|Pašovan|Black market|Smuggled/, '🌑', '#c08cff'],
  [/Úplat|Mlčení|Udání|Padělatel|Podstrčen|Noční návštěva|[Bb]ribe|silence|Denunciation|forger|Planted|Night visit/, '🗝', '#ff5f4f'],
  [/Úvěr|Splátka|loan|repayment/, '🏦', '#6fa8d6'],
  [/Clo|daň|toll|tax/, '⚖', '#d2be96'],
  [/Masti|lazaret|sirotky|Chléb|vdově|Mecenášství|slavnost|Hasičský|Pisálci|Salves|hospital|orphans|Bread|widow|Patronage|celebration|Firemen|Scribblers/, '🏘', '#2fd4bf'],
];

export function ledgerLook(label: string, amount: number): LedgerLook {
  for (const [re, icon, color] of RULES) if (re.test(label)) return { icon, color };
  return amount >= 0 ? { icon: '✦', color: '#3fd68f' } : { icon: '▾', color: '#ff5f4f' };
}
