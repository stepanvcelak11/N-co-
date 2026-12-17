// Turns an event option's free-text hint ("+5 důvěry u Aliance, −20 loajalita")
// into coloured effect chips: green = helps you, red = hurts you, amber = gamble.
export type ChipKind = 'good' | 'bad' | 'warn' | 'neutral';
export interface HintChip {
  text: string;
  icon: string;
  kind: ChipKind;
}

const TOPICS: [RegExp, string, boolean | null][] = [
  // [pattern, icon, "more is better" (null = affects the war, not you)]
  [/podezření/i, '🔍', false],
  [/hybnost|morálk|vojsk/i, '⚔', null],
  [/důvěr/i, '🤝', true],
  [/loajalit/i, '👷', true],
  [/zl\.|pokladn/i, '💰', true],
  [/stráž/i, '🛡', true],
  [/sír|železa|dřev|surovin/i, '📦', true],
  [/střípek|zpráv/i, '🕯', true],
  [/den|zdrží|stojí|výrob/i, '⏳', true],
];

export function hintChips(hint: string, label = ''): HintChip[] {
  // Money promised in the option's own label ("Prozradit trasy (+300 zl.)") counts too.
  const money = label.match(/\(([+−-]\s?[\d\s]+zl\.)\)/);
  const fromLabel: HintChip[] = money ? [{ text: money[1], icon: '💰', kind: money[1].startsWith('+') ? 'good' : 'bad' }] : [];
  if (!hint || hint === '—') return fromLabel;
  return fromLabel.concat(hint
    .split(/[,;]\s+/)
    .map((raw) => raw.trim())
    .filter(Boolean)
    .map((text) => {
      const topic = TOPICS.find(([re]) => re.test(text));
      const icon = topic?.[1] ?? '•';
      if (/\d+\s*%:|riziko|Riskantní|ztráta/.test(text)) return { text, icon: '🎲', kind: 'warn' as const };
      if (/Bez následků|Nic neshoří|Výroba běží|zachráněna/.test(text)) return { text, icon: '✓', kind: 'good' as const };
      if (/Shoří|zdrží|stojí|přísnější|Ceny surovin \+/.test(text)) return { text, icon: topic?.[1] ?? '⚠', kind: 'bad' as const };
      // The sign that belongs to the topic: first signed number after the topic word, else a leading sign.
      const at = topic ? text.search(topic[0]) : 0;
      const m = text.slice(at).match(/([+−-])\s?\d/) ?? text.match(/([+−-])\s?\d/) ?? text.match(/^([+−-])/);
      const sign = m ? (m[1] === '+' ? 1 : -1) : /^Získáte|^Dostanete|^Zpravodajský/.test(text) ? 1 : 0;
      if (!topic || topic[2] === null || sign === 0) return { text, icon, kind: 'neutral' as const };
      const better = topic[2] ? sign > 0 : sign < 0;
      return { text, icon, kind: better ? ('good' as const) : ('bad' as const) };
    }));
}

/** Overall tone of an option: drives the stripe colour. */
export function hintTone(chips: HintChip[]): ChipKind {
  const g = chips.filter((c) => c.kind === 'good').length;
  const b = chips.filter((c) => c.kind === 'bad').length;
  if (chips.some((c) => c.kind === 'warn')) return 'warn';
  if (g && !b) return 'good';
  if (b && !g) return 'bad';
  if (g && b) return 'warn';
  return 'neutral';
}

/** Index of the option a cautious advisor would pick: most good effects, fewest bad or risky ones. */
export function safestOption(options: { chips: HintChip[]; ok: boolean }[]): number {
  let best = -1;
  let bestScore = -Infinity;
  options.forEach((o, i) => {
    if (!o.ok) return;
    const score = o.chips.reduce((a, c) => a + (c.kind === 'good' ? 1 : c.kind === 'bad' ? -1.2 : c.kind === 'warn' ? -0.6 : 0), 0);
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  });
  return best;
}
