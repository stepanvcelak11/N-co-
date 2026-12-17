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
  [/^(Městský trh|Town market)/, '🏘', '#4cc3b0'],
  [/Pokuta cechu|Guild fine/, '⚖', '#e5584a'],
  [/^(Mzdy|Wages)/, '👷', '#f08a3c'],
  [/^Nákup:|Spekulativní nákup|Palivo|^Purchase:|Speculative purchase|Fuel/, '🛒', '#9fb4c8'],
  [/^(Nádeník|Labourer)/, '🧺', '#9fb4c8'],
  [/^(Vývoj|Research)/, '🔬', '#5aa9e6'],
  [/^(Výsada|Privilege)/, '👑', '#f2c14e'],
  [/[Dd]luhopis|^Kupon|[Bb]onds?\b|coupon/, '📜', '#f2c14e'],
  [/^Prodej|Spekulace|^Sale|Speculation/, '💰', '#f2c14e'],
  [/^Nástupné|^Prémie|^Protinabídka|stávky|Žoldnéř|^Signing fee|^Bonus|^Counter-offer|[Ss]trike|Mercenar/, '🤝', '#56c28a'],
  [/^(Rozšíření|Expansion)/, '🏗', '#c8a05a'],
  [/Zpravodajství|Informace|Dvojitý agent|Tajné jednání|Intelligence|Information|Double agent|Secret talks/, '🕯', '#b48cf2'],
  [/Černý trh|Pašovan|Black market|Smuggled/, '🌑', '#b48cf2'],
  [/Úplat|Mlčení|Udání|Padělatel|Podstrčen|Noční návštěva|[Bb]ribe|silence|Denunciation|forger|Planted|Night visit/, '🗝', '#e5584a'],
  [/Úvěr|Splátka|loan|repayment/, '🏦', '#5aa9e6'],
  [/Clo|daň|toll|tax/, '⚖', '#8b909c'],
  [/Masti|lazaret|sirotky|Chléb|vdově|Mecenášství|slavnost|Hasičský|Pisálci|Salves|hospital|orphans|Bread|widow|Patronage|celebration|Firemen|Scribblers/, '🏘', '#4cc3b0'],
];

export function ledgerLook(label: string, amount: number): LedgerLook {
  for (const [re, icon, color] of RULES) if (re.test(label)) return { icon, color };
  return amount >= 0 ? { icon: '✦', color: '#4cc38a' } : { icon: '▾', color: '#e5584a' };
}
