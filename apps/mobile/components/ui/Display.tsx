import type { ReactNode } from 'react';
import { View } from 'react-native';
import { colors, radii, spacing } from '../../theme';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';

/** Big number with a label, for the single most important figure on a screen. */
export function HeroNumber({ value, label, caption }: { value: string; label: string; caption?: string }) {
  return (
    <View style={{ alignItems: 'center', gap: spacing.xxs }} accessible accessibilityLabel={`${value} ${label}${caption ? `. ${caption}` : ''}`}>
      <AppText variant="hero" color={colors.accent}>
        {value}
      </AppText>
      <AppText variant="callout" color={colors.textSecondary}>
        {label}
      </AppText>
      {caption ? (
        <AppText variant="footnote" color={colors.textTertiary} align="center">
          {caption}
        </AppText>
      ) : null}
    </View>
  );
}

/**
 * Progress toward a personal goal. Amber while under or at the goal, ember when over. It never turns
 * green during an evening — reaching a drinking goal is information, not an achievement to chase.
 */
export function GoalBar({ value, goal, label }: { value: number; goal: number; label: string }) {
  const ratio = goal > 0 ? Math.min(value / goal, 1) : 0;
  const over = value > goal + 1e-9;
  return (
    <View style={{ gap: spacing.xs }} accessible accessibilityLabel={label}>
      <View style={{ height: 10, borderRadius: radii.pill, backgroundColor: colors.surfaceHighlight, overflow: 'hidden' }}>
        <View style={{ width: `${Math.round(ratio * 100)}%`, height: '100%', borderRadius: radii.pill, backgroundColor: over ? colors.safety : colors.accent }} />
      </View>
      <AppText variant="footnote" color={over ? colors.safety : colors.textSecondary}>
        {label}
      </AppText>
    </View>
  );
}

/** A short, friendly explanation line with an icon. */
export function Hint({ icon = 'info.circle', children }: { icon?: IconName; children: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' }}>
      <View style={{ paddingTop: 2 }}>
        <Icon name={icon} size={15} color={colors.textTertiary} />
      </View>
      <AppText variant="footnote" color={colors.textTertiary} style={{ flex: 1 }}>
        {children}
      </AppText>
    </View>
  );
}

/** Brass divider with a centred ornament — a small lounge flourish for section breaks. */
export function Divider() {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
      <View style={{ width: 6, height: 6, transform: [{ rotate: '45deg' }], backgroundColor: colors.brass }} />
      <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
    </View>
  );
}
