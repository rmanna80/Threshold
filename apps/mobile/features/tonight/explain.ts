import type { StandardDrinkDefinition } from '@threshold/shared-types';

/** One plain sentence explaining what the app counts. */
export function standardDrinkExplainer(def: StandardDrinkDefinition): string {
  const base = `1 ${def.label} = ${def.gramsEthanol} g of pure alcohol`;
  if (def.region === 'US') return `${base} — about a 12 oz beer (5%), a 5 oz glass of wine (12%) or a 1.5 oz shot (40%).`;
  if (def.region === 'UK') return `${base} — about half a pint of ordinary-strength beer or a single 25 ml measure of spirits.`;
  return `${base}. Bigger or stronger drinks count as more.`;
}

export function greeting(now: number): string {
  const h = new Date(now).getHours();
  if (h >= 5 && h < 12) return 'Good morning';
  if (h >= 12 && h < 17) return 'Good afternoon';
  return 'Good evening';
}
