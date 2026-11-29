import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { colors, radii, spacing } from '../../theme';
import { AppText } from './AppText';
import { Icon, IconBadge, type IconName } from './Icon';

export interface CardProps {
  title?: string;
  subtitle?: string;
  icon?: IconName;
  right?: ReactNode;
  children?: ReactNode;
  onPress?: () => void;
  tone?: 'default' | 'accent' | 'safety' | 'goal' | 'info';
  style?: ViewStyle;
  accessibilityLabel?: string;
  accessibilityHint?: string;
}

const toneStyles: Record<NonNullable<CardProps['tone']>, ViewStyle> = {
  default: {},
  accent: { borderColor: colors.brass, backgroundColor: colors.surfaceRaised },
  safety: { borderColor: colors.safety, backgroundColor: colors.safetyTint },
  goal: { borderColor: colors.goalComplete, backgroundColor: colors.goalCompleteTint },
  info: { borderColor: colors.border, backgroundColor: colors.surfaceRaised },
};

const iconColors: Record<NonNullable<CardProps['tone']>, { color: string; background: string }> = {
  default: { color: colors.brass, background: colors.brassTint },
  accent: { color: colors.accent, background: colors.accentTint },
  safety: { color: colors.safety, background: colors.safetyTint },
  goal: { color: colors.goalComplete, background: colors.goalCompleteTint },
  info: { color: colors.info, background: colors.infoTint },
};

export function Card({ title, subtitle, icon, right, children, onPress, tone = 'default', style, accessibilityLabel, accessibilityHint }: CardProps) {
  const content = (
    <>
      {title || right ? (
        <View style={styles.header}>
          {icon ? <IconBadge name={icon} {...iconColors[tone]} /> : null}
          <View style={styles.headerText}>
            {title ? <AppText variant="headline">{title}</AppText> : null}
            {subtitle ? (
              <AppText variant="footnote" color={colors.textSecondary}>
                {subtitle}
              </AppText>
            ) : null}
          </View>
          {right}
          {onPress && !right ? <Icon name="chevron.right" size={14} color={colors.textTertiary} /> : null}
        </View>
      ) : null}
      {children}
    </>
  );
  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? [title, subtitle].filter(Boolean).join('. ')}
        accessibilityHint={accessibilityHint}
        style={({ pressed }) => [styles.card, toneStyles[tone], pressed && styles.pressed, style]}
      >
        {content}
      </Pressable>
    );
  }
  return (
    <View style={[styles.card, toneStyles[tone], style]} accessible={Boolean(accessibilityLabel)} accessibilityLabel={accessibilityLabel}>
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
  pressed: { opacity: 0.85, transform: [{ scale: 0.99 }] },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  headerText: { flex: 1, gap: spacing.xxs },
});
