import { HOUR_MS, formatDuration, formatMeasurementValue, nightAfterSession } from '@threshold/core';
import { router } from 'expo-router';
import { View } from 'react-native';
import { AppText, Button, Card, Chip, Hint, ListRow, Screen, SectionHeader, Stat } from '../../components/ui';
import { describeAssociation } from '../../features/insights/observations';
import { BaselineSummaryCard } from '../../features/recovery/BaselineSummaryCard';
import { useAnalytics } from '../../hooks/useAnalytics';
import { useBaselines, useSleepNights } from '../../hooks/useHealth';
import { useNow } from '../../hooks/useNow';
import { useRecoveryOutlook } from '../../hooks/useRecovery';
import { definitionFor, formatDateKey, formatDay, formatNumber } from '../../lib/format';
import { useAppStore } from '../../stores/appStore';
import { colors, spacing } from '../../theme';

export default function Mornings() {
  const prefs = useAppStore((s) => s.preferences);
  const def = definitionFor(prefs);
  const analytics = useAnalytics(8);
  const sleep = useSleepNights(14);
  const baselines = useBaselines();
  const now = useNow(60_000);
  const a = analytics.data;
  const last = a?.sessions.find((s) => s.endedAt !== null);
  const lastCheckin = last ? a?.checkins.find((c) => c.sessionId === last.sessionId) : undefined;
  const outlook = useRecoveryOutlook(last?.sessionId);
  const decision = outlook.data?.decision;
  // Same rule the prediction features use: the first sleep starting after the last drink, within 18 h of the end.
  const nightAfter = last?.endedAt
    ? (nightAfterSession(sleep.data ?? [], { startedAt: last.startedAt, endedAt: last.endedAt, tzOffsetMin: 0 }, last.lastDrinkAt ?? null) ?? undefined)
    : undefined;
  const sleepBaseline = baselines.data?.baselines.find((b) => b.kind === 'sleep_asleep');
  const obs = a ? describeAssociation(a.sleepVsPeakPace, { exposureHigh: 'more concentrated drinking', outcome: 'sleep quality', higherIsBetter: true }) : null;

  return (
    <Screen>
      <View style={{ gap: spacing.xs, marginTop: spacing.sm }}>
        <AppText variant="title1" accessibilityRole="header">
          Mornings
        </AppText>
        <AppText color={colors.textSecondary}>See how last night went and how you feel today.</AppText>
      </View>

      {last && !lastCheckin && now - (last.endedAt ?? 0) < 48 * HOUR_MS ? (
        <Card title="How are you feeling?" subtitle="A quick check-in about last night — under 30 seconds." icon="sunrise.fill" tone="accent">
          <Button label="Start check-in" icon="checkmark.circle.fill" onPress={() => router.push({ pathname: '/checkin', params: { sessionId: last.sessionId } })} />
        </Card>
      ) : null}

      {last ? (
        <>
          <SectionHeader title={`Last night · ${formatDay(last.startedAt)}`} />
          <Card onPress={() => router.push({ pathname: '/session/[id]', params: { id: last.sessionId } })} accessibilityLabel="Last night’s details">
            <View style={{ flexDirection: 'row', gap: spacing.lg }}>
              <Stat label="Drinks" value={formatNumber(last.standardDrinks)} unit={def.labelPlural} />
              <Stat label="How long" value={formatDuration(last.activeDurationMs)} />
              <Stat label="Busiest hour" value={formatNumber(last.peakStandardDrinksIn60Min)} />
            </View>
            <Hint icon="hand.tap">Tap to see every drink from that night.</Hint>
          </Card>

          <Card title="Your sleep" icon="bed.double.fill" tone="info" right={nightAfter ? <Chip label="Apple Health" /> : <Chip label="No data" tone="missing" />}>
            {nightAfter ? (
              <View style={{ gap: spacing.xs }}>
                <AppText variant="title2">{formatMeasurementValue('sleep_asleep', nightAfter.asleepMinutes)} asleep</AppText>
                <AppText color={colors.textSecondary}>
                  Woke up {nightAfter.interruptions} time{nightAfter.interruptions === 1 ? '' : 's'}
                  {sleepBaseline && sleepBaseline.maturity !== 'insufficient' && sleepBaseline.median !== null
                    ? ` · you usually sleep ${formatMeasurementValue('sleep_asleep', sleepBaseline.median)}`
                    : ''}
                </AppText>
              </View>
            ) : (
              <AppText color={colors.textSecondary}>No sleep was recorded for this night. Wear your watch to bed, or connect Apple Health in You → Privacy.</AppText>
            )}
          </Card>

          {lastCheckin ? (
            <Card title="How you felt" icon="face.smiling" right={<Chip label="Your answer" />}>
              <AppText>
                Overall {lastCheckin.overallSeverity ?? '—'}/10 · Sleep quality {lastCheckin.sleepQuality ?? '—'}/10
              </AppText>
            </Card>
          ) : null}
        </>
      ) : (
        <Card icon="moon.zzz" title="Nothing here yet" subtitle="After your first night, you’ll see how it went and how you slept." />
      )}

      {obs ? (
        <Card title="Something we noticed" icon="lightbulb" tone="info">
          <AppText>{obs}</AppText>
        </Card>
      ) : null}

      <BaselineSummaryCard />

      {decision ? (
        <Card title="Morning forecast" icon="sparkles" right={<Chip label="Coming later" tone="experimental" />}>
          {decision.status === 'shown' ? (
            <View style={{ gap: spacing.xs }}>
              <AppText>
                Estimated chance of {decision.outcome}: {Math.round(decision.probability * 100)}%
                {decision.interval ? ` (likely ${Math.round(decision.interval[0] * 100)}–${Math.round(decision.interval[1] * 100)}%)` : ''}
              </AppText>
              <Hint>
                {decision.message}
                {decision.personalized ? ' Adjusted to your previous check-ins.' : ''}
              </Hint>
            </View>
          ) : (
            <AppText variant="footnote" color={colors.textSecondary}>
              {decision.message} Your check-ins help build this feature.
            </AppText>
          )}
        </Card>
      ) : null}

      {(a?.checkins ?? []).length > 0 ? (
        <>
          <SectionHeader title="Past check-ins" />
          <Card>
            {(a?.checkins ?? []).slice(0, 10).map((c) => (
              <ListRow key={c.id} icon="sunrise.fill" title={formatDateKey(c.localDate)} subtitle={`Overall ${c.overallSeverity ?? '—'}/10 · Sleep ${c.sleepQuality ?? '—'}/10`} />
            ))}
          </Card>
        </>
      ) : null}
      <Button label="Check in without a night" variant="ghost" onPress={() => router.push('/checkin')} />
    </Screen>
  );
}
