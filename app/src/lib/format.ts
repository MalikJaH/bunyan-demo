/**
 * Latin-digit number formatting, matching the prototype. Negative numbers get a
 * left-to-right mark so the minus sign stays in front inside Arabic (RTL) text.
 */
export const fmt = (n: number, d = 0) => {
  const v = Number.isFinite(n) ? n : 0;
  const s = v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  return s.startsWith('-') ? `‎${s}` : s;
};

export const ROLE_AR = { front: 'أمامي', side: 'جانبي', rear: 'خلفي' } as const;
