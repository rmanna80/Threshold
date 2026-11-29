import { formatMeasurementValue } from '@threshold/core';
import type { BaselineSummary } from '@threshold/shared-types';
import { router } from 'expo-router';
import { View } from 'react-native';
import { AppText, Card, Hint, IconBadge, type IconName } from '../../components/ui';
import { useBaselines } from '../../hooks/useHealth';
import { colors, spacing } from '../../theme';

const LABEL: Record<string, { name: string; icon: IconName }> = {
  resting_heart_rate: { name: 'Resting heart rate', icon: 'heart.fill' },
  hrv_sdnn: { name: 'Heart rate variability', icon: 'waveform.path.ecg' },
  sleep_asleep: { name: 'Sleep', icon: 'bed.double.fill' },
  respiratory_rate: { name: 'Breathing rate while asleep', icon: 'lungs.fill' },
};

const MIN_DAYS = 14;

function status(b: BaselineSummary): string {
  if (b.maturity === 'established') return `Based on ${b.distinctDays} days`;
  return `Still learning · ${Math.min(b.distinctDays, MIN_DAYS)} of ${MIN_DAYS} days`;
}

/** "Your usual" — personal typical values, with plain-language data-sufficiency labels. */
export function BaselineSummaryCard() {
  const q = useBaselines();
  if (!q.data) return null;
  if (!q.data.available) {
    return (
      <Card title="Your usual" subtitle="Connect Apple Health to see your typical heart rate and sleep" icon="heart.text.square" onPress={() => router.push('/settings/privacy')} accessibilityHint="Opens permission settings" />
    );
  }
  const shown = q.data.baselines.filter((b) => LABEL[b.kind]);
  if (shown.length === 0) return null;
  return (
    <Card title="Your usual" subtitle="Your typical numbers on nights without drinking" icon="heart.text.square">
      {shown.map((b) => {
        const l = LABEL[b.kind]!;
        return (
          <View key={`${b.kind}-${b.context}`} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <IconBadge name={l.icon} color={colors.info} background={colors.infoTint} />
            <View style={{ flex: 1, gap: spacing.xxs }}>
              <AppText variant="callout">{l.name}</AppText>
              <AppText variant="footnote" color={colors.textTertiary}>
                {status(b)}
              </AppText>
            </View>
            <AppText variant="headline" color={b.maturity === 'insufficient' ? colors.textTertiary : colors.textPrimary}>
              {b.maturity === 'insufficient' || b.median === null ? '—' : formatMeasurementValue(b.kind, b.median)}
            </AppText>
          </View>
        );
      })}
      <Hint>These describe you, not medical normal ranges.</Hint>
    </Card>
  );
}
