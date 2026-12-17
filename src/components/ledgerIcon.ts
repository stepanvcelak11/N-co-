// Classifies free-text ledger labels into an icon and colour so money
// movements read at a glance (delivery, wages, market, bonds, shady deals...).
import { CHART } from '../art/charts';

export interface LedgerLook {
  icon: string;
  color: string;
}

const RULES: [RegExp, string, string][] = [
  [/^Impérium:/, '📦', CHART.EMPIRE],
  [/^Aliance:/, '📦', CHART.ALLIANCE],
  [/^Mzdy/, '👷', '#f08a3c'],
  [/^Nákup:|Spekulativní nákup|Palivo/, '🛒', '#9fb4c8'],
  [/^Nádeník/, '🧺', '#9fb4c8'],
  [/^Vývoj/, '🔬', '#5aa9e6'],
  [/^Výsada/, '👑', '#f2c14e'],
  [/^Prodej|Spekulace/, '💰', '#f2c14e'],
  [/[Dd]luhopis|^Kupon/, '📜', '#f2c14e'],
  [/^Nástupné|^Prémie|^Protinabídka|stávky|Žoldnéř/, '🤝', '#56c28a'],
  [/^Rozšíření/, '🏗', '#c8a05a'],
  [/Zpravodajství|Informace|Dvojitý agent|Tajné jednání/, '🕯', '#b48cf2'],
  [/Černý trh|Pašovan/, '🌑', '#b48cf2'],
  [/Úplat|Mlčení|Udání|Padělatel|Podstrčen|Noční návštěva/, '🗝', '#e5584a'],
  [/Úvěr|Splátka/, '🏦', '#5aa9e6'],
  [/Clo|daň/, '⚖', '#8b909c'],
  [/Masti|lazaret|sirotky|Chléb|vdově|Mecenášství|slavnost|Hasičský|Pisálci/, '🏘', '#4cc3b0'],
];

export function ledgerLook(label: string, amount: number): LedgerLook {
  for (const [re, icon, color] of RULES) if (re.test(label)) return { icon, color };
  return amount >= 0 ? { icon: '✦', color: '#4cc38a' } : { icon: '▾', color: '#e5584a' };
}
