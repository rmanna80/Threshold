import type { BeverageCategory } from '@threshold/shared-types';
import type { IconName } from '../../components/ui';

export const CATEGORY_ICONS: Readonly<Record<BeverageCategory, IconName>> = {
  beer: 'mug.fill',
  wine: 'wineglass.fill',
  spirits: 'drop.halffull',
  cocktail: 'sparkles',
  hard_seltzer: 'bubbles.and.sparkles',
  cider: 'leaf.fill',
  mixed_drink: 'takeoutbag.and.cup.and.straw.fill',
  nonalcoholic: 'cup.and.saucer.fill',
  water: 'drop.fill',
  custom: 'wineglass',
};

/** Friendly names for the drink menu. */
export const MENU_LABELS: Readonly<Record<BeverageCategory, string>> = {
  beer: 'Beer',
  wine: 'Wine',
  spirits: 'Whiskey & spirits',
  cocktail: 'Cocktails',
  hard_seltzer: 'Seltzer',
  cider: 'Cider',
  mixed_drink: 'Mixed drinks',
  nonalcoholic: 'Alcohol-free',
  water: 'Water',
  custom: 'Something else',
};
