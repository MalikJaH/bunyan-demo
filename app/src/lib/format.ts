/** Latin-digit number formatting, matching the prototype. */
export const fmt = (n: number, d = 0) =>
  (Number.isFinite(n) ? n : 0).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });

export const ROLE_AR = { front: 'أمامي', side: 'جانبي', rear: 'خلفي' } as const;
